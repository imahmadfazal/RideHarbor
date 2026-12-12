import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import {
    toWhatsappDigits,
    slugify,
    getCompanySource,
    isPlacesConfigured,
    syncCompaniesFromPlaces,
} from "../services/companySource.js";
import { todayDateString } from "../utils/dateHelpers.js";
import generateToken from "../utils/generateToken.js";

const savedEnv = { ...process.env };
afterEach(() => {
    process.env = { ...savedEnv };
});

// ---- toWhatsappDigits: partitions = Pakistani mobile (valid), landline / other (invalid) ----

test("toWhatsappDigits_internationalMobile_returnsDigits", () => {
    assert.equal(toWhatsappDigits("+92 300 5107693"), "923005107693");
});

test("toWhatsappDigits_localMobileWithLeadingZero_convertsToInternational", () => {
    assert.equal(toWhatsappDigits("0311-1431433"), "923111431433");
});

test("toWhatsappDigits_landline_returnsEmpty", () => {
    assert.equal(toWhatsappDigits("+92 51 2851412"), "");
});

test("toWhatsappDigits_emptyOrMissing_returnsEmpty", () => {
    assert.equal(toWhatsappDigits(""), "");
    assert.equal(toWhatsappDigits(undefined), "");
});

test("toWhatsappDigits_oneDigitShort_returnsEmpty", () => {
    assert.equal(toWhatsappDigits("+92 300 510769"), ""); // boundary: 11 digits instead of 12
});

// ---- slugify ----

test("slugify_nameWithSymbols_returnsLowercaseDashed", () => {
    assert.equal(slugify("Al-Sadiq Rent a Car!"), "al-sadiq-rent-a-car");
});

test("slugify_veryLongName_isCappedAt80Characters", () => {
    assert.equal(slugify("a".repeat(200)).length, 80);
});

// ---- company source switch ----

test("getCompanySource_unset_defaultsToStatic", () => {
    delete process.env.COMPANY_SOURCE;
    assert.equal(getCompanySource(), "static");
});

test("getCompanySource_places_returnsPlaces", () => {
    process.env.COMPANY_SOURCE = "Places";
    assert.equal(getCompanySource(), "places");
});

test("isPlacesConfigured_blankKey_isFalse", () => {
    process.env.GOOGLE_PLACES_API_KEY = "   ";
    assert.equal(isPlacesConfigured(), false);
});

test("syncCompaniesFromPlaces_noKey_throwsBeforeAnyRequest", async () => {
    delete process.env.GOOGLE_PLACES_API_KEY;
    await assert.rejects(syncCompaniesFromPlaces(), /GOOGLE_PLACES_API_KEY is not set/);
});

// ---- small utils ----

test("todayDateString_now_returnsYyyyMmDd", () => {
    assert.match(todayDateString(), /^\d{4}-\d{2}-\d{2}$/);
});

test("generateToken_user_signsIdAndRoleWithSecret", () => {
    process.env.JWT_SECRET = "test-secret";
    const token = generateToken({ _id: "u1", role: "admin" });
    const decoded = jwt.verify(token, "test-secret");
    assert.equal(decoded.id, "u1");
    assert.equal(decoded.role, "admin");
    assert.ok(decoded.exp > decoded.iat);
});
