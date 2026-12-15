#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <linux/capability.h>
#include <linux/magic.h>
#include <linux/memfd.h>
#include <linux/openat2.h>
#include <linux/stat.h>
#include <poll.h>
#include <signal.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/stat.h>
#include <sys/statfs.h>
#include <sys/syscall.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

// 仅操作本进程新建的合成资源，不接收凭据、路径或外部 PID。
static const char sample[] = "ADUI-SYNTHETIC-ONLY\n";
static const unsigned int stat_mask = STATX_TYPE | STATX_MODE | STATX_INO |
    STATX_UID | STATX_GID | STATX_NLINK | STATX_SIZE | STATX_MNT_ID;

// 只接受固定主组的重复表示，不接受任何额外组权限。
enum identity_stage {
    IDENTITY_OK = 0,
    IDENTITY_IDS = 31,
    IDENTITY_GROUP_QUERY = 32,
    IDENTITY_GROUP_POLICY = 33,
    IDENTITY_NO_NEW_PRIVS = 34,
    IDENTITY_CAP_QUERY = 35,
    IDENTITY_CAP_POLICY = 36
};

static enum identity_stage identity(void) {
    struct __user_cap_header_struct header = { _LINUX_CAPABILITY_VERSION_3, 0 };
    struct __user_cap_data_struct caps[2] = { { 0 } };
    if (getuid() != 999 || geteuid() != 999 || getgid() != 999 || getegid() != 999)
        return IDENTITY_IDS;
    const int count = getgroups(0, NULL);
    if (count < 0) return IDENTITY_GROUP_QUERY;
    if (count > 1) return IDENTITY_GROUP_POLICY;
    if (count == 1) {
        gid_t group = 0;
        if (getgroups(1, &group) != 1) return IDENTITY_GROUP_QUERY;
        if (group != 999) return IDENTITY_GROUP_POLICY;
    }
    if (prctl(PR_GET_NO_NEW_PRIVS, 0, 0, 0, 0) != 1) return IDENTITY_NO_NEW_PRIVS;
    if (syscall(SYS_capget, &header, caps) != 0) return IDENTITY_CAP_QUERY;
    for (size_t i = 0; i < 2; ++i) {
        if (caps[i].effective || caps[i].permitted || caps[i].inheritable)
            return IDENTITY_CAP_POLICY;
    }
    return IDENTITY_OK;
}

static int restricted_open(int directory, const char *name, int flags, unsigned long resolve) {
    const struct open_how how = { .flags = (unsigned long)flags, .resolve = resolve };
    return (int)syscall(SYS_openat2, directory, name, &how, sizeof(how));
}

static bool snapshot(int fd, struct statx *value) {
    return statx(fd, "", AT_EMPTY_PATH, stat_mask, value) == 0 &&
        (value->stx_mask & stat_mask) == stat_mask && value->stx_ino != 0 &&
        value->stx_mnt_id != 0;
}

static bool same_inode(const struct statx *first, const struct statx *second) {
    return first->stx_mnt_id == second->stx_mnt_id && first->stx_ino == second->stx_ino &&
        first->stx_dev_major == second->stx_dev_major && first->stx_dev_minor == second->stx_dev_minor &&
        first->stx_mode == second->stx_mode && first->stx_uid == second->stx_uid &&
        first->stx_gid == second->stx_gid && first->stx_nlink == second->stx_nlink &&
        first->stx_size == second->stx_size;
}

static bool close_checked(int fd) {
    return fd < 0 || close(fd) == 0;
}

// 受限相对查找与自建文件测试，不使用保留数据库挂载。
static bool synthetic_open(void) {
    char path[] = "/tmp/adui-capability-XXXXXX";
    if (mkdtemp(path) == NULL) return false;
    int root = -1, created = -1, first = -1, second = -1, rejected = -1;
    bool file_exists = false, link_exists = false, ok = false;
    struct statx original = { 0 }, a = { 0 }, b = { 0 }, directory = { 0 };
    root = open(path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
    if (root < 0 || !snapshot(root, &directory) || directory.stx_mode != (S_IFDIR | 0700) ||
        directory.stx_uid != 999 || directory.stx_gid != 999) goto done;
    created = openat(root, "sample", O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
    if (created < 0) goto done;
    file_exists = true;
    if (write(created, sample, sizeof(sample) - 1) != (ssize_t)(sizeof(sample) - 1)) goto done;
    first = restricted_open(root, "sample", O_RDONLY | O_CLOEXEC,
        RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS | RESOLVE_NO_XDEV);
    second = restricted_open(root, "sample", O_RDONLY | O_CLOEXEC,
        RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS | RESOLVE_NO_XDEV);
    if (first < 0 || second < 0 || !snapshot(created, &original) ||
        !snapshot(first, &a) || !snapshot(second, &b) ||
        !same_inode(&original, &a) || !same_inode(&a, &b) || a.stx_mnt_id != directory.stx_mnt_id ||
        a.stx_mode != (S_IFREG | 0600) || a.stx_uid != 999 || a.stx_gid != 999 ||
        a.stx_nlink != 1 || a.stx_size != sizeof(sample) - 1) goto done;
    if (symlinkat("sample", root, "link") != 0) goto done;
    link_exists = true;
    rejected = restricted_open(root, "link", O_RDONLY | O_CLOEXEC,
        RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS | RESOLVE_NO_XDEV);
    if (rejected >= 0 || errno != ELOOP) goto done;
    rejected = restricted_open(root, "..", O_PATH | O_CLOEXEC,
        RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS | RESOLVE_NO_XDEV);
    if (rejected >= 0 || errno != EXDEV) goto done;
    ok = true;
done:
    if (!close_checked(rejected)) ok = false;
    if (!close_checked(second)) ok = false;
    if (!close_checked(first)) ok = false;
    if (!close_checked(created)) ok = false;
    if (link_exists && unlinkat(root, "link", 0) != 0) ok = false;
    if (file_exists && unlinkat(root, "sample", 0) != 0) ok = false;
    if (!close_checked(root)) ok = false;
    if (rmdir(path) != 0) ok = false;
    return ok;
}

static bool inherited_sample(int fd) {
    char path[64], bytes[sizeof(sample)] = { 0 };
    struct stat before = { 0 }, after = { 0 };
    int size = snprintf(path, sizeof(path), "/proc/self/fd/%d", fd);
    if (size <= 0 || (size_t)size >= sizeof(path)) return false;
    int reopened = open(path, O_RDONLY | O_CLOEXEC);
    if (reopened < 0) return false;
    // 匿名 memfd 不要求非零挂载 ID，按设备、inode 和文件元数据比较。
    bool ok = fstat(fd, &before) == 0 && fstat(reopened, &after) == 0 &&
        before.st_dev == after.st_dev && before.st_ino != 0 && before.st_ino == after.st_ino &&
        before.st_mode == after.st_mode && before.st_uid == after.st_uid &&
        before.st_gid == after.st_gid && before.st_size == after.st_size &&
        before.st_nlink == 0 && after.st_nlink == 0 &&
        after.st_mode == (S_IFREG | 0600) && after.st_uid == 999 && after.st_gid == 999 &&
        after.st_size == (off_t)(sizeof(sample) - 1) &&
        fcntl(reopened, F_GET_SEALS) == (F_SEAL_SEAL | F_SEAL_SHRINK | F_SEAL_GROW | F_SEAL_WRITE) &&
        read(reopened, bytes, sizeof(bytes)) == (ssize_t)(sizeof(sample) - 1) &&
        memcmp(bytes, sample, sizeof(sample) - 1) == 0;
    if (!close_checked(reopened)) ok = false;
    return ok;
}

// 封印只保护字节与长度，不阻止权限修改。
static bool synthetic_seal(void) {
    const int seals = F_SEAL_SEAL | F_SEAL_SHRINK | F_SEAL_GROW | F_SEAL_WRITE;
    int fd = (int)syscall(SYS_memfd_create, "adui-capability", MFD_ALLOW_SEALING | MFD_CLOEXEC);
    if (fd < 0) return false;
    bool ok = false;
    struct stat info = { 0 };
    if (fchmod(fd, 0600) != 0 || write(fd, sample, sizeof(sample) - 1) != (ssize_t)(sizeof(sample) - 1) ||
        fcntl(fd, F_ADD_SEALS, seals) != 0 || fcntl(fd, F_GET_SEALS) != seals) goto done;
    if (pwrite(fd, "X", 1, 0) != -1 || errno != EPERM) goto done;
    if (ftruncate(fd, 0) != -1 || errno != EPERM) goto done;
    if (ftruncate(fd, (off_t)sizeof(sample)) != -1 || errno != EPERM) goto done;
    if (fchmod(fd, 0640) != 0 || fstat(fd, &info) != 0 || (info.st_mode & 0777) != 0640 ||
        fchmod(fd, 0600) != 0) goto done;
    pid_t child = fork();
    if (child < 0) goto done;
    if (child == 0) _exit(inherited_sample(fd) && close_checked(fd) ? 0 : 1);
    int status = 0;
    pid_t waited;
    do { waited = waitpid(child, &status, 0); } while (waited < 0 && errno == EINTR);
    ok = waited == child && WIFEXITED(status) && WEXITSTATUS(status) == 0;
done:
    if (!close_checked(fd)) ok = false;
    return ok;
}

// 只观察并回收本程序创建的子进程。
static bool synthetic_process(void) {
    int barrier[2] = { -1, -1 };
    if (pipe2(barrier, O_CLOEXEC) != 0) return false;
    pid_t child = fork();
    if (child == 0) {
        if (!close_checked(barrier[1])) _exit(1);
        char byte;
        ssize_t n;
        do { n = read(barrier[0], &byte, 1); } while (n < 0 && errno == EINTR);
        _exit(n == 0 && close_checked(barrier[0]) ? 0 : 1);
    }
    bool ok = false, waited = false;
    int pidfd = -1, proc = -1, directory = -1, again = -1, old_stat = -1;
    struct statfs filesystem = { 0 };
    struct statx a = { 0 }, b = { 0 };
    struct stat self_ns = { 0 }, child_ns = { 0 };
    char name[32];
    int read_end = barrier[0];
    barrier[0] = -1;
    if (!close_checked(read_end)) goto done;
    if (child < 0) goto done;
    pidfd = (int)syscall(SYS_pidfd_open, child, 0);
    proc = open("/proc", O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
    int size = snprintf(name, sizeof(name), "%ld", (long)child);
    if (pidfd < 0 || proc < 0 || size <= 0 || (size_t)size >= sizeof(name) ||
        fstatfs(proc, &filesystem) != 0 || filesystem.f_type != PROC_SUPER_MAGIC) goto done;
    struct pollfd observed = { .fd = pidfd, .events = POLLIN };
    if (poll(&observed, 1, 0) != 0) goto done;
    directory = restricted_open(proc, name, O_PATH | O_DIRECTORY | O_CLOEXEC,
        RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS | RESOLVE_NO_XDEV);
    again = restricted_open(proc, name, O_PATH | O_DIRECTORY | O_CLOEXEC,
        RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS | RESOLVE_NO_XDEV);
    if (directory < 0 || again < 0 || !snapshot(directory, &a) || !snapshot(again, &b) ||
        !same_inode(&a, &b) || stat("/proc/self/ns/pid", &self_ns) != 0 ||
        fstatat(directory, "ns/pid", &child_ns, 0) != 0 || self_ns.st_dev != child_ns.st_dev ||
        self_ns.st_ino != child_ns.st_ino) goto done;
    int write_end = barrier[1];
    barrier[1] = -1;
    if (!close_checked(write_end)) goto done;
    if (poll(&observed, 1, 2000) != 1 || !(observed.revents & POLLIN)) goto done;
    int status = 0;
    pid_t result;
    do { result = waitpid(child, &status, 0); } while (result < 0 && errno == EINTR);
    waited = result == child;
    if (!waited || !WIFEXITED(status) || WEXITSTATUS(status) != 0 ||
        poll(&observed, 1, 0) != 1 || (observed.revents & (POLLIN | POLLHUP)) != (POLLIN | POLLHUP)) goto done;
    old_stat = openat(directory, "stat", O_RDONLY | O_NOFOLLOW | O_CLOEXEC);
    ok = old_stat < 0 && (errno == ENOENT || errno == ESRCH);
done:
    if (!close_checked(barrier[0])) ok = false;
    if (!close_checked(barrier[1])) ok = false;
    if (child > 0 && !waited) {
        int status = 0;
        if (kill(child, SIGKILL) != 0 && errno != ESRCH) ok = false;
        pid_t result;
        do { result = waitpid(child, &status, 0); } while (result < 0 && errno == EINTR);
        if (result != child) ok = false;
    }
    if (!close_checked(old_stat)) ok = false;
    if (!close_checked(again)) ok = false;
    if (!close_checked(directory)) ok = false;
    if (!close_checked(proc)) ok = false;
    if (!close_checked(pidfd)) ok = false;
    return ok;
}

// 固定单一入口，失败只返回阶段退出码。
int main(int argc, char **argv) {
    if (argc != 2 || strcmp(argv[1], "--self-test") != 0) return 2;
    const enum identity_stage stage = identity();
    if (stage != IDENTITY_OK) return stage;
    if (!synthetic_open()) return 4;
    if (!synthetic_seal()) return 5;
    if (!synthetic_process()) return 6;
    puts("{\"status\":\"GATEWAY_TRUST_NATIVE_CAPABILITY_SELF_TEST_V3\",\"syntheticOnly\":true,"
         "\"identityMatched\":true,\"restrictedOpenMatched\":true,\"sealMatched\":true,"
         "\"forkInheritanceMatched\":true,\"ownChildRecoveryMatched\":true,"
         "\"fixedImageVerified\":false,\"actualCredentialAccessed\":false,"
         "\"databaseAccessed\":false,\"databaseAuthenticated\":false,"
         "\"databaseBackendsReclaimed\":false,\"productionAdmitted\":false}");
    return 0;
}
