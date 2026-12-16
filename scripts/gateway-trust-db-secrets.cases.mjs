import assert from "node:assert/strict";
import test from "node:test";
import {
  linkSync,
  lstatSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
  createGuardedGatewayTrustSecretLease,
  createGatewayTrustSecretLease,
} from "./gateway-trust-db-secrets.mjs";

function fixture() {
  const state = { directory: "", paths: { owner: "", inspector: "" }, failAt: "" };
  const guard = {
    protectDirectory: (path) => {
      state.directory = path;
      assert.deepEqual(readdirSync(path), []);
      if (state.failAt === "directory") throw new Error("模拟外部秘密");
    },
    verifyFile: (path) => {
      const role = path.endsWith("owner.password") ? "owner" : "inspector";
      state.paths[role] = path;
      assert.equal(dirname(path), state.directory);
      assert.equal(lstatSync(path).size, 0);
      if (state.failAt === role) throw new Error("模拟外部秘密");
    },
    assertComplete: (paths) => {
      assert.deepEqual(paths, state.paths);
      assert.ok(Object.values(paths).every((path) => lstatSync(path).size === 0));
      if (state.failAt === "complete") throw new Error("模拟外部秘密");
    },
    assertCurrent: (paths) => {
      assert.deepEqual(paths, state.paths);
      assert.ok(Object.values(paths).every((path) => lstatSync(path).size === 43));
      if (state.failAt === "current") throw new Error("模拟 ACL 漂移");
    },
  };
  return { state, guard };
}

void test("两角色先核验全部空文件再生成独立口令并清零本次读取缓冲", async () => {
  const f = fixture();
  const lease = createGuardedGatewayTrustSecretLease(f.guard);
  try {
    lease.assertCurrent();
    const owner = readFileSync(f.state.paths.owner);
    const inspector = readFileSync(f.state.paths.inspector);
    try {
      assert.match(owner.toString("ascii"), /^[A-Za-z0-9_-]{43}$/u);
      assert.match(inspector.toString("ascii"), /^[A-Za-z0-9_-]{43}$/u);
      assert.ok(!owner.equals(inspector));
      let returned = Buffer.alloc(0);
      await lease.withPassword("owner", (bytes) => {
        returned = bytes;
        assert.ok(bytes.equals(owner));
      });
      assert.ok(returned.every((byte) => byte === 0));
      await lease.withPassword("inspector", (bytes) => {
        assert.ok(bytes.equals(inspector));
      });
      assert.deepEqual(Object.keys(lease), ["assertCurrent", "withPassword", "release"]);
    } finally {
      owner.fill(0);
      inspector.fill(0);
    }
  } finally {
    lease.release();
  }
  assert.equal(lstatSync(f.state.directory, { throwIfNoEntry: false }), undefined);
  lease.release();
  assert.throws(() => lease.assertCurrent(), /租约已失效/u);
});

void test("任一目录或空文件权限失败时不保留本次已确认文件和目录", () => {
  for (const stage of ["directory", "owner", "inspector", "complete", "current"]) {
    const f = fixture();
    f.state.failAt = stage;
    assert.throws(() => createGuardedGatewayTrustSecretLease(f.guard), /可信采集独立凭据失败/u);
    assert.equal(lstatSync(f.state.directory, { throwIfNoEntry: false }), undefined);
  }
});

void test("凭据内容变化拒绝使用且外部异常不回显", async () => {
  const f = fixture();
  const lease = createGuardedGatewayTrustSecretLease(f.guard);
  try {
    await assert.rejects(
      lease.withPassword("owner", () => {
        throw new Error("模拟外部秘密");
      }),
      { message: "可信采集独立凭据失败：受控凭据使用未完成" },
    );
    writeFileSync(f.state.paths.owner, "a".repeat(43));
    assert.throws(() => lease.assertCurrent(), /复核失败/u);
    let called = false;
    await assert.rejects(
      lease.withPassword("owner", () => {
        called = true;
      }),
      /使用未完成/u,
    );
    assert.equal(called, false);
  } finally {
    lease.release();
  }
});

void test("秘密使用期间拒绝并发调用和回收，异常结束后仍清零并允许回收", async () => {
  const f = fixture();
  const lease = createGuardedGatewayTrustSecretLease(f.guard);
  let captured = Buffer.alloc(0);
  try {
    await assert.rejects(
      lease.withPassword("owner", async (bytes) => {
        captured = bytes;
        await assert.rejects(
          lease.withPassword("inspector", () => {}),
          /租约状态或角色无效/u,
        );
        assert.throws(() => lease.release(), /禁止回收/u);
        throw new Error("模拟秘密异常");
      }),
      /受控凭据使用未完成/u,
    );
    assert.ok(captured.every((byte) => byte === 0));
    lease.assertCurrent();
  } finally {
    lease.release();
  }
});

void test("未知文件或同名替换对象不得删除且恢复原身份后可以精确回收", () => {
  const f = fixture();
  const lease = createGuardedGatewayTrustSecretLease(f.guard);
  const original = join(f.state.directory, "original");
  renameSync(f.state.paths.owner, original);
  writeFileSync(f.state.paths.owner, "模拟未知文件", { flag: "wx" });
  try {
    assert.throws(() => lease.assertCurrent(), /复核失败/u);
    assert.throws(() => lease.release(), /回收未确认/u);
    assert.equal(readFileSync(f.state.paths.owner, "utf8"), "模拟未知文件");
    assert.ok(lstatSync(original).isFile());
    assert.equal(lstatSync(f.state.paths.inspector, { throwIfNoEntry: false }), undefined);
  } finally {
    unlinkSync(f.state.paths.owner);
    renameSync(original, f.state.paths.owner);
    lease.release();
  }
});

void test("硬链接变化拒绝读取或删除，独立解除外部链接后只回收本次文件", () => {
  const f = fixture();
  const lease = createGuardedGatewayTrustSecretLease(f.guard);
  const extra = join(f.state.directory, "extra");
  linkSync(f.state.paths.owner, extra);
  try {
    assert.throws(() => lease.assertCurrent(), /复核失败/u);
    assert.throws(() => lease.release(), /回收未确认/u);
    assert.ok(lstatSync(f.state.paths.owner).isFile());
    assert.ok(lstatSync(extra).isFile());
  } finally {
    unlinkSync(extra);
    lease.release();
  }
});

void test("实际凭据入口不以非 Windows 文件模式替代 NTFS 核验", async () => {
  if (process.platform !== "win32")
    await assert.rejects(createGatewayTrustSecretLease(), /仅允许 Windows 本机 NTFS/u);
  else assert.equal(typeof createGatewayTrustSecretLease, "function");
});

void test("写入后及每次使用前复核权限，权限漂移阻止读取", async () => {
  const f = fixture();
  const lease = createGuardedGatewayTrustSecretLease(f.guard);
  try {
    f.state.failAt = "current";
    let called = false;
    await assert.rejects(
      lease.withPassword("owner", () => {
        called = true;
      }),
      /使用未完成/u,
    );
    assert.equal(called, false);
    assert.throws(() => lease.assertCurrent(), /复核失败/u);
  } finally {
    lease.release();
  }
});
