import java.io.OutputStream;
import java.io.PrintStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.Method;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.List;
import java.util.Arrays;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

public final class AduiRbacProbe {
    private static final String PACKAGE = "com.hivemq.extensions.rbac.file.";
    private static final Path HOME = Path.of("/opt/hivemq/extensions/hivemq-file-rbac-extension");
    private static final Path RBAC = HOME.resolve("hivemq-file-rbac-extension-4.6.20.jar");
    private static final Path BROKER = Path.of("/opt/hivemq/bin/hivemq.jar");
    private static final String[] TOPICS = {
        "spBv1.0/ADuiLab/NBIRTH/Node",
        "spBv1.0/ADuiLab/DBIRTH/Node/Device",
        "spBv1.0/ADuiLab/DDATA/Node/Device",
        "spBv1.0/ADuiLab/NDEATH/Node",
        "spBv1.0/ADuiLab/DDEATH/Node/Device"
    };

    private static void require(boolean condition) {
        if (!condition) throw new IllegalStateException();
    }

    private static Class<?> fixedClass(URLClassLoader loader, String name, Path jar) throws Exception {
        Class<?> type = Class.forName(name, false, loader);
        require(type.getClassLoader() == loader);
        require(Path.of(type.getProtectionDomain().getCodeSource().getLocation().toURI()).equals(jar));
        return type;
    }

    private static Object construct(Class<?> type, Class<?>[] types, Object... args) throws Exception {
        Constructor<?> constructor = type.getDeclaredConstructor(types);
        constructor.setAccessible(true);
        return constructor.newInstance(args);
    }

    private static Object call(Class<?> type, Object target, String name, Class<?>[] types, Object... args) throws Exception {
        Method method = type.getDeclaredMethod(name, types);
        method.setAccessible(true);
        return method.invoke(target, args);
    }

    private static Object get(Object target, String name) throws Exception {
        return call(target.getClass(), target, name, new Class<?>[0]);
    }

    private static void checkPermission(Object permission, boolean gateway, int index) throws Exception {
        require(TOPICS[index].equals(get(permission, "getTopic")));
        require((gateway ? "SUBSCRIBE" : "PUBLISH").equals(((Enum<?>) get(permission, "getActivity")).name()));
        require((gateway || index == 3 ? "ONE" : "ZERO").equals(((Enum<?>) get(permission, "getQos")).name()));
        require((gateway ? "ALL" : "NOT_RETAINED").equals(((Enum<?>) get(permission, "getRetain")).name()));
        require("NOT_SHARED".equals(((Enum<?>) get(permission, "getSharedSubscription")).name()));
        require("#".equals(get(permission, "getSharedGroup")));
    }

    private static byte[][] checkUser(Object user, boolean gateway) throws Exception {
        require((gateway ? "lab-sparkplug-gateway" : "lab-sparkplug-edge").equals(get(user, "getName")));
        require(List.of(gateway ? "gateway-read" : "edge-publish").equals(get(user, "getRoles")));
        String[] fields = ((String) get(user, "getPassword")).split(":", -1);
        require(fields.length == 3 && "210000".equals(fields[1]));
        byte[] salt = Base64.getDecoder().decode(fields[0]);
        byte[] hash = Base64.getDecoder().decode(fields[2]);
        require(salt.length == 32 && hash.length == 64);
        require(fields[0].equals(Base64.getEncoder().encodeToString(salt)));
        require(fields[2].equals(Base64.getEncoder().encodeToString(hash)));
        return new byte[][] {salt, hash};
    }

    private static void checkHashing(URLClassLoader loader) throws Exception {
        Class<?> hashing = fixedClass(loader, PACKAGE + "utils.Hashing", RBAC);
        char[] password = "adui-public-compatibility-fixture".toCharArray();
        byte[] salt = new byte[32];
        Arrays.fill(salt, (byte) 19);
        PBEKeySpec spec = new PBEKeySpec(password, salt, 210000, 512);
        byte[] expected = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA512").generateSecret(spec).getEncoded();
        byte[] actual = (byte[]) call(hashing, null, "createHash", new Class<?>[] {String.class, String.class, int.class},
            Base64.getEncoder().encodeToString(new String(password).getBytes(StandardCharsets.US_ASCII)),
            Base64.getEncoder().encodeToString(salt), 210000);
        try {
            require(MessageDigest.isEqual(expected, actual));
        } finally {
            spec.clearPassword();
            Arrays.fill(password, '\0');
            Arrays.fill(expected, (byte) 0);
            Arrays.fill(actual, (byte) 0);
        }
    }

    private static void check(URLClassLoader loader) throws Exception {
        Class<?> sdk = fixedClass(loader, "com.hivemq.extension.sdk.api.ExtensionMain", BROKER);
        Class<?> main = fixedClass(loader, PACKAGE + "FileAuthMain", RBAC);
        require(sdk.isAssignableFrom(main));
        for (Method method : sdk.getMethods()) {
            main.getMethod(method.getName(), method.getParameterTypes());
        }
        Class<?> parserType = fixedClass(loader, PACKAGE + "configuration.XmlParser", RBAC);
        Class<?> configType = fixedClass(loader, PACKAGE + "configuration.entities.ExtensionConfig", RBAC);
        Class<?> authType = fixedClass(loader, PACKAGE + "configuration.entities.FileAuthConfig", RBAC);
        Class<?> validatorType = fixedClass(loader, PACKAGE + "configuration.ConfigCredentialsValidator", RBAC);
        fixedClass(loader, "jakarta.xml.bind.JAXBContext", RBAC);
        Object parser = construct(parserType, new Class<?>[0]);
        Object config = call(parserType, parser, "unmarshalExtensionConfig", new Class<?>[] {Path.class}, HOME.resolve("conf/config.xml"));
        require(config.getClass() == configType);
        require(Integer.valueOf(60).equals(get(config, "getReloadInterval")));
        require("HASHED".equals(((Enum<?>) get(config, "getPasswordType")).name()));
        require(Boolean.FALSE.equals(get(config, "isNextExtensionInsteadOfFail")));
        Object listeners = get(config, "getListenerNames");
        require(listeners == null || ((java.util.Set<?>) listeners).isEmpty());
        Object auth = call(parserType, parser, "unmarshalFileAuthConfig", new Class<?>[] {Path.class}, HOME.resolve("conf/credentials.xml"));
        require(auth.getClass() == authType);
        Class<?>[] validationTypes = {configType, authType};
        Object valid = call(validatorType, null, "validateConfig", validationTypes, config, auth);
        require(Boolean.TRUE.equals(get(valid, "isValidationSuccessful")));
        List<?> users = (List<?>) get(auth, "getUsers");
        List<?> roles = (List<?>) get(auth, "getRoles");
        require(users.size() == 2 && roles.size() == 2);
        byte[][] first = checkUser(users.get(0), true);
        byte[][] second = checkUser(users.get(1), false);
        try {
            require(!MessageDigest.isEqual(first[0], second[0]) && !MessageDigest.isEqual(first[1], second[1]));
        } finally {
            for (byte[] bytes : first) Arrays.fill(bytes, (byte) 0);
            for (byte[] bytes : second) Arrays.fill(bytes, (byte) 0);
        }
        for (int roleIndex = 0; roleIndex < roles.size(); roleIndex++) {
            Object role = roles.get(roleIndex);
            boolean gateway = roleIndex == 0;
            require((gateway ? "gateway-read" : "edge-publish").equals(get(role, "getId")));
            List<?> permissions = (List<?>) get(role, "getPermissions");
            require(permissions.size() == TOPICS.length);
            for (int index = 0; index < TOPICS.length; index++) checkPermission(permissions.get(index), gateway, index);
        }
        call(authType, auth, "setUsers", new Class<?>[] {List.class}, List.of());
        Object invalid = call(validatorType, null, "validateConfig", validationTypes, config, auth);
        require(Boolean.FALSE.equals(get(invalid, "isValidationSuccessful")));
        checkHashing(loader);
    }

    public static void main(String[] args) {
        PrintStream report = System.out;
        int status = 1;
        try {
            System.setOut(new PrintStream(OutputStream.nullOutputStream()));
            System.setErr(new PrintStream(OutputStream.nullOutputStream()));
            require(args.length == 0 && Runtime.version().feature() == 21);
            require(Files.isRegularFile(BROKER, LinkOption.NOFOLLOW_LINKS));
            require(Files.isRegularFile(RBAC, LinkOption.NOFOLLOW_LINKS));
            require(Files.notExists(HOME.resolve("credentials-archive"), LinkOption.NOFOLLOW_LINKS));
            try (URLClassLoader loader = new URLClassLoader(new URL[] {RBAC.toUri().toURL(), BROKER.toUri().toURL()}, ClassLoader.getPlatformClassLoader())) {
                Thread.currentThread().setContextClassLoader(loader);
                check(loader);
            }
            require(Files.notExists(HOME.resolve("credentials-archive"), LinkOption.NOFOLLOW_LINKS));
            report.println("ADUI_SPARKPLUG_JVM_PREFLIGHT_OK");
            report.flush();
            status = 0;
        } catch (Throwable ignored) {
            // 固定失败；不输出异常或凭据。
        }
        System.exit(status);
    }
}
