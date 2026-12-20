package com.ppcharcoal.sudoku;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;

/**
 * Fetches a new version of the game, which is one HTML file, and checks it before it is ever used.
 * A version is accepted only when it is signed with the same key as the installed app, so a file that
 * was changed on the way, or by anyone without that key, is refused. No Android classes in here, so it
 * can be tested on a computer.
 */
final class Updater {
    private static final int MAX_LIST = 64 * 1024, MAX_GAME = 8 * 1024 * 1024;

    private final String base;
    private final PublicKey key;
    private final File file;

    Updater(String base, PublicKey key, File file) {
        this.base = base;
        this.key = key;
        this.file = file;
    }

    /** The description of the newest version in a channel: "release" or "testing". */
    byte[] check(String channel) throws IOException {
        if (!"release".equals(channel) && !"testing".equals(channel)) throw new IOException("channel");
        return get(base + channel + ".json?t=" + System.currentTimeMillis(), MAX_LIST);
    }

    /** Downloads a version, checks it and stores it. Nothing is replaced unless every check passes. */
    void install(int code, int shell, String sha256, byte[] signature) throws IOException, GeneralSecurityException {
        Signature s = Signature.getInstance("SHA256withRSA");
        s.initVerify(key);
        s.update(statement(code, shell, sha256).getBytes("UTF-8"));
        if (!s.verify(signature)) throw new GeneralSecurityException("signature");
        byte[] game = get(base + "games/" + code + ".html", MAX_GAME);
        if (!hash(game).equals(sha256)) throw new GeneralSecurityException("content");
        File part = new File(file.getPath() + ".part");
        FileOutputStream out = new FileOutputStream(part);
        try {
            out.write(game);
            out.getFD().sync();
        } finally {
            out.close();
        }
        if (!part.renameTo(file)) throw new IOException("store");
    }

    static String statement(int code, int shell, String sha256) {
        return "sudoku " + code + " " + shell + " " + sha256;
    }

    static String hash(byte[] data) throws GeneralSecurityException {
        StringBuilder b = new StringBuilder();
        for (byte x : MessageDigest.getInstance("SHA-256").digest(data)) b.append(String.format("%02x", x & 255));
        return b.toString();
    }

    static byte[] read(File f) throws IOException {
        InputStream in = new FileInputStream(f);
        try {
            return all(in, MAX_GAME);
        } finally {
            in.close();
        }
    }

    private static byte[] get(String url, int max) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(12000);
        c.setReadTimeout(20000);
        c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException("status " + c.getResponseCode());
            InputStream in = c.getInputStream();
            try {
                return all(in, max);
            } finally {
                in.close();
            }
        } finally {
            c.disconnect();
        }
    }

    private static byte[] all(InputStream in, int max) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) > 0; ) {
            out.write(b, 0, n);
            if (out.size() > max) throw new IOException("size");
        }
        return out.toByteArray();
    }
}
