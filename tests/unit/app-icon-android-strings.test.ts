import { describe, expect, it } from "vitest";

import {
  escapeAndroidResourceString,
  generateAndroidStringsXML,
} from "../../src/features/app-icon-generator/lib/appIconGenerator.js";

/**
 * PG-15 / PD-2: the App Icon Generator collected an app name and wrote it
 * nowhere, so the one file that could carry it — `android/values/strings.xml`,
 * where a launcher label actually lives — is now generated from it. That turns
 * a free-text field into build input, and this is the pure half of that: a
 * name that survives `aapt` has to satisfy two escaping layers at once.
 *
 * The order matters and is the reason this is a table rather than a comment:
 * backslash first, because every later rule introduces one, and `&` before the
 * angle brackets, because the entity spellings contain it.
 */

describe("app-icon Android string resource escaping", () => {
  it("passes an ordinary name through untouched", () => {
    expect(escapeAndroidResourceString("My App")).toBe("My App");
  });

  it("escapes the characters aapt rejects unescaped in string content", () => {
    expect(escapeAndroidResourceString("Bob's \"Icon\"")).toBe(
      "Bob\\'s \\\"Icon\\\"",
    );
    expect(escapeAndroidResourceString("C:\\path")).toBe("C:\\\\path");
  });

  it("escapes the XML metacharacters, and does not double-escape its own entities", () => {
    expect(escapeAndroidResourceString("Tom & Jerry")).toBe("Tom &amp; Jerry");
    expect(escapeAndroidResourceString("&amp;")).toBe("&amp;amp;");
    expect(escapeAndroidResourceString("<b>x</b>")).toBe("&lt;b&gt;x&lt;/b&gt;");
  });

  it("escapes a leading @ or ?, which a resource file reads as a reference", () => {
    expect(escapeAndroidResourceString("@android")).toBe("\\@android");
    expect(escapeAndroidResourceString("?style")).toBe("\\?style");
    // Only leading: mid-string is text, and escaping it would show a slash.
    expect(escapeAndroidResourceString("Q&A")).toBe("Q&amp;A");
    expect(escapeAndroidResourceString("me@home")).toBe("me@home");
  });

  it("composes both layers on a name that needs each of them", () => {
    expect(escapeAndroidResourceString("A\\<&'\"b")).toBe(
      "A\\\\&lt;&amp;\\'\\\"b",
    );
  });

  it("writes the resource shape a launcher label expects", () => {
    expect(generateAndroidStringsXML("Zephyr")).toBe(
      [
        '<?xml version="1.0" encoding="utf-8"?>',
        "<resources>",
        '    <string name="app_name">Zephyr</string>',
        "</resources>",
      ].join("\n"),
    );
  });

  it("is the only emitter of the resource, so a name cannot bypass escaping", () => {
    // The template interpolates through `escapeAndroidResourceString` and
    // nowhere else; a later edit that inlines the value would produce a
    // well-formed-looking file for ordinary names and a corrupt one for the
    // rest, which is exactly the class of bug this test exists to catch.
    expect(generateAndroidStringsXML("<x>")).toContain("&lt;x&gt;");
    expect(generateAndroidStringsXML("<x>")).not.toContain("><x<");
  });
});
