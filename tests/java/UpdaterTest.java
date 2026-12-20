package com.ppcharcoal.sudoku;

import com.sun.net.httpserver.HttpServer;
import java.io.File;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.security.KeyPairGenerator;
import java.security.PublicKey;
import java.security.cert.CertificateFactory;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Serves updates/ from this computer and installs from it: UpdaterTest <updates folder> <app certificate> */
public class UpdaterTest {
    static final Map<String, byte[]> files = new HashMap<>();

    static String field(String json, String name) {
        Matcher m = Pattern.compile("\"" + name + "\": \"?([^\",\n]+)").matcher(json);
        m.find();
        return m.group(1);
    }
    static void refused(String what, Updater u, int code, int shell, String sha, byte[] sig, File f) throws Exception {
        byte[] before = f.exists() ? Files.readAllBytes(f.toPath()) : null;
        try { u.install(code, shell, sha, sig); } catch (Exception e) {
            if (before == null ? f.exists() : !java.util.Arrays.equals(before, Files.readAllBytes(f.toPath()))) throw new AssertionError(what + " changed the stored game");
            System.out.println("refused " + what + ": " + e.getMessage());
            return;
        }
        throw new AssertionError("accepted " + what);
    }
    public static void main(String[] a) throws Exception {
        File dir = new File(a[0]);
        String json = new String(Files.readAllBytes(new File(dir, "testing.json").toPath()), "UTF-8");
        int code = Integer.parseInt(field(json, "code")), shell = Integer.parseInt(field(json, "shell"));
        String sha = field(json, "sha256"), path = "/games/" + code + ".html";
        byte[] sig = Base64.getDecoder().decode(field(json, "signature")), game = Files.readAllBytes(new File(dir, path).toPath());
        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        s.createContext("/", x -> { byte[] b = files.get(x.getRequestURI().getPath()); x.sendResponseHeaders(b == null ? 404 : 200, b == null ? -1 : b.length); if (b != null) x.getResponseBody().write(b); x.close(); });
        s.start();
        try {
            PublicKey key = CertificateFactory.getInstance("X.509").generateCertificate(Files.newInputStream(new File(a[1]).toPath())).getPublicKey();
            File f = File.createTempFile("game", ".html"); f.delete();
            Updater u = new Updater("http://127.0.0.1:" + s.getAddress().getPort() + "/", key, f);
            try { u.check("testing"); throw new AssertionError("404"); } catch (java.io.IOException e) { System.out.println("missing list: " + e.getMessage()); }
            try { u.check("../x"); throw new AssertionError("channel"); } catch (java.io.IOException e) { }
            files.put("/testing.json", json.getBytes("UTF-8"));
            if (!new String(u.check("testing"), "UTF-8").equals(json)) throw new AssertionError("list");
            refused("a missing game", u, code, shell, sha, sig, f);
            files.put(path, game);
            u.install(code, shell, sha, sig);
            if (!java.util.Arrays.equals(Updater.read(f), game)) throw new AssertionError("stored");
            System.out.println("installed version " + code + ", " + game.length + " bytes");
            byte[] changed = game.clone(); changed[5000] ^= 1; files.put(path, changed);
            refused("a changed game", u, code, shell, sha, sig, f);
            refused("a changed game with its own hash", u, code, shell, Updater.hash(changed), sig, f);
            files.put(path, game); files.put("/games/" + (code + 1) + ".html", game);
            refused("a changed version number", u, code + 1, shell, sha, sig, f);
            refused("a changed app version", u, code, shell + 1, sha, sig, f);
            files.put(path, new byte[9 * 1024 * 1024]);
            refused("a huge file", u, code, shell, sha, sig, f);
            files.put(path, game);
            KeyPairGenerator g = KeyPairGenerator.getInstance("RSA"); g.initialize(2048);
            refused("another key", new Updater("http://127.0.0.1:" + s.getAddress().getPort() + "/", g.generateKeyPair().getPublic(), f), code, shell, sha, sig, f);
            f.delete();
            System.out.println("ok");
        } finally { s.stop(0); }
    }
}
