package com.caretrail;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Walks seeded case CT-2026-1001 through the full state machine against an in-memory H2 database.
 */
@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class CareCaseLifecycleIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    @Test
    void fullLifecycleFromConsultationToPaidBalance() throws Exception {
        String patient = login("patient@caretrail.io");
        String doctor = login("doctor@caretrail.io");
        String billing = login("billing@caretrail.io");
        String insurer = login("insurer@caretrail.io");

        // Catalog is public
        mvc.perform(get("/api/catalog/options"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hospitalName").value("ABC General Hospital"))
                .andExpect(jsonPath("$.tariffItems.length()").value(8));

        // Seeded cases visible to the patient
        JsonNode cases = body(mvc.perform(get("/api/cases").header("Authorization", bearer(patient))).andExpect(status().isOk()));
        assertThat(cases.size()).isEqualTo(4);
        long caseId = findCaseId(cases, "CT-2026-1001");

        // Billing cannot bill before the doctor finishes (state-machine guard -> 409)
        mvc.perform(post("/api/cases/" + caseId + "/billing").header("Authorization", bearer(billing))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"items\":[{\"category\":\"CONSULTATION\",\"description\":\"Specialist Consultation\",\"billedAmount\":800}]}"))
                .andExpect(status().isConflict());

        // Patient cannot act as doctor (RBAC -> 403)
        mvc.perform(put("/api/cases/" + caseId + "/consultation").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON).content(consultationJson()))
                .andExpect(status().isForbidden());

        // Doctor logs consultation
        mvc.perform(put("/api/cases/" + caseId + "/consultation").header("Authorization", bearer(doctor))
                        .contentType(MediaType.APPLICATION_JSON).content(consultationJson()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("BILLING_PENDING"))
                .andExpect(jsonPath("$.clinicalRecord.diagnosisTitle").value("Acute Upper Respiratory Infection"));

        // Billing submits 3 items = 2,950
        mvc.perform(post("/api/cases/" + caseId + "/billing").header("Authorization", bearer(billing))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"items\":["
                                + "{\"category\":\"CONSULTATION\",\"description\":\"Specialist Consultation\",\"billedAmount\":800},"
                                + "{\"category\":\"LAB_TEST\",\"description\":\"CBC Blood Panel\",\"billedAmount\":1200},"
                                + "{\"category\":\"PHARMACY\",\"description\":\"Pharmacy & Medical Consumables\",\"billedAmount\":950}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLAIM_SUBMITTED"))
                .andExpect(jsonPath("$.claim.totalBilled").value(2950.00))
                .andExpect(jsonPath("$.claim.claimNumber").value("CLM-2026-8803"));

        // Insurer asks for verification, patient answers
        mvc.perform(post("/api/claims/" + caseId + "/request-verification").header("Authorization", bearer(insurer))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"verificationCategory\":\"Confirm Diagnostic Lab Reference ID\",\"note\":\"Share CBC lab ref\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTION_REQUIRED"));
        mvc.perform(post("/api/claims/" + caseId + "/submit-verification").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"verificationResponse\":\"Lab Ref #ABC-LAB-90412\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UNDER_REVIEW"))
                .andExpect(jsonPath("$.actionRequiredNote").doesNotExist());

        // Auto-check: 10% co-pay on medical items, pharmacy rejected -> 720 + 1080 + 0 = 1800
        JsonNode auto = body(mvc.perform(post("/api/claims/" + caseId + "/auto-check").header("Authorization", bearer(insurer)))
                .andExpect(status().isOk()));
        assertThat(auto.get("estimatedTotalApproved").decimalValue()).isEqualByComparingTo("1800.00");
        assertThat(auto.get("suggestions").get(2).get("itemStatus").asText()).isEqualTo("REJECTED");

        // Settle with the suggestions
        StringBuilder decisions = new StringBuilder();
        for (JsonNode s : auto.get("suggestions")) {
            if (!decisions.isEmpty()) {
                decisions.append(',');
            }
            decisions.append(json.writeValueAsString(Map.of(
                    "billItemId", s.get("billItemId").asLong(),
                    "itemStatus", s.get("itemStatus").asText(),
                    "approvedAmount", s.get("approvedAmount").decimalValue(),
                    "decisionReason", s.get("decisionReason").asText())));
        }
        mvc.perform(post("/api/claims/" + caseId + "/settle").header("Authorization", bearer(insurer))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"insurerRemarks\":\"Settled per ABC Gold Shield terms.\",\"decisions\":[" + decisions + "]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SETTLED"))
                .andExpect(jsonPath("$.claim.totalApproved").value(1800.00))
                .andExpect(jsonPath("$.claim.patientPayable").value(1150.00))
                .andExpect(jsonPath("$.claim.paymentStatus").value("BALANCE_DUE"))
                .andExpect(jsonPath("$.policy.utilizedAmount").value(4220.00));

        // Patient pays; paying twice is a 409
        mvc.perform(post("/api/claims/" + caseId + "/pay-balance").header("Authorization", bearer(patient)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.claim.paymentStatus").value("PAID_IN_FULL"))
                .andExpect(jsonPath("$.timelineEvents[-1:].stageTitle").value("Patient Paid Remaining Balance"));
        mvc.perform(post("/api/claims/" + caseId + "/pay-balance").header("Authorization", bearer(patient)))
                .andExpect(status().isConflict());
    }

    @Test
    void patientCanStartVisitAndRegister() throws Exception {
        String patient = login("patient@caretrail.io");
        JsonNode policies = body(mvc.perform(get("/api/policies/my").header("Authorization", bearer(patient))).andExpect(status().isOk()));
        assertThat(policies.size()).isEqualTo(2);
        assertThat(policies.get(0).get("remainingCoverage").decimalValue()).isEqualByComparingTo("497580.00");

        mvc.perform(post("/api/cases").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"policyId\":" + policies.get(1).get("id").asLong() + ",\"chiefComplaintTags\":[\"Stomach Infection\"]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.caseCode").value("CT-2026-1005"))
                .andExpect(jsonPath("$.hospitalName").value("ABC General Hospital"))
                .andExpect(jsonPath("$.doctor.fullName").value("Dr. Priya Nair"))
                .andExpect(jsonPath("$.status").value("CONSULTATION_PENDING"));

        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Test Patient\",\"email\":\"new@caretrail.io\",\"password\":\"password123\","
                                + "\"initialPolicy\":{\"providerName\":\"ABC Health Insurance\",\"policyNumber\":\"POL-NEW-1\","
                                + "\"planName\":\"ABC Silver\",\"coverageLimit\":200000,\"copayPercentage\":10,"
                                + "\"deductibleRemaining\":0,\"validUntil\":\"2099-12-31\"}}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.role").value("PATIENT"));

        mvc.perform(get("/api/cases")).andExpect(status().isUnauthorized());
    }

    @Test
    void staffSignUpNeedsAdminApprovalAndAdminCanDeactivate() throws Exception {
        String staffJson = "{\"fullName\":\"Dr. Rohan Iyer\",\"email\":\"rohan@caretrail.io\",\"password\":\"password123\","
                + "\"role\":\"DOCTOR\",\"specialty\":\"%s\"}";
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(staffJson.formatted("Astrology")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(staffJson.formatted("Orthopedics")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").doesNotExist())
                .andExpect(jsonPath("$.user.role").value("DOCTOR"))
                .andExpect(jsonPath("$.user.specialty").value("Orthopedics"))
                .andExpect(jsonPath("$.user.departmentOrOrg").value("ABC General Hospital"));
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"X\",\"email\":\"x@caretrail.io\",\"password\":\"password123\",\"role\":\"ADMIN\"}"))
                .andExpect(status().isBadRequest());

        // Not approved yet: the right password is refused with a clear message, a wrong one looks like any bad login
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"rohan@caretrail.io\",\"password\":\"password123\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("waiting for approval")));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"rohan@caretrail.io\",\"password\":\"wrong-password\"}"))
                .andExpect(status().isUnauthorized());

        String admin = login("admin@caretrail.io");
        String doctor = login("doctor@caretrail.io");
        mvc.perform(get("/api/admin/users").header("Authorization", bearer(doctor))).andExpect(status().isForbidden());
        JsonNode users = body(mvc.perform(get("/api/admin/users").header("Authorization", bearer(admin))).andExpect(status().isOk()));
        JsonNode rohan = findByEmail(users, "rohan@caretrail.io");
        assertThat(rohan.get("status").asText()).isEqualTo("PENDING_APPROVAL");
        long rohanId = rohan.get("id").asLong();

        // Pending doctors are not offered for booking and are not in the staff list
        JsonNode doctors = body(mvc.perform(get("/api/doctors").header("Authorization", bearer(doctor))).andExpect(status().isOk()));
        assertThat(doctors.findValuesAsText("fullName")).containsExactly("Dr. Priya Nair");

        mvc.perform(post("/api/admin/users/" + rohanId + "/approve").header("Authorization", bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));
        mvc.perform(post("/api/admin/users/" + rohanId + "/approve").header("Authorization", bearer(admin)))
                .andExpect(status().isConflict());
        String rohanToken = login("rohan@caretrail.io");
        JsonNode staff = body(mvc.perform(get("/api/staff").header("Authorization", bearer(rohanToken))).andExpect(status().isOk()));
        assertThat(staff.findValuesAsText("email")).contains("doctor@caretrail.io", "billing@caretrail.io",
                "insurer@caretrail.io", "rohan@caretrail.io", "admin@caretrail.io");
        assertThat(staff.findValuesAsText("role")).doesNotContain("PATIENT");

        // Deactivating cuts off an existing session and blocks login; the admin cannot lock themself out
        mvc.perform(post("/api/admin/users/" + rohanId + "/deactivate").header("Authorization", bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DISABLED"));
        mvc.perform(get("/api/cases").header("Authorization", bearer(rohanToken))).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"rohan@caretrail.io\",\"password\":\"password123\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("deactivated")));
        long adminId = findByEmail(users, "admin@caretrail.io").get("id").asLong();
        mvc.perform(post("/api/admin/users/" + adminId + "/deactivate").header("Authorization", bearer(admin)))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/admin/users/" + rohanId + "/activate").header("Authorization", bearer(admin)))
                .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    void changePasswordAndAdminResetWithTemporaryPassword() throws Exception {
        String patient = login("patient@caretrail.io");
        String change = "{\"currentPassword\":\"%s\",\"newPassword\":\"%s\"}";
        mvc.perform(post("/api/auth/change-password").contentType(MediaType.APPLICATION_JSON).content(change.formatted("password123", "newSecret456")))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/change-password").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON).content(change.formatted("wrong-one", "newSecret456")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/change-password").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON).content(change.formatted("password123", "short")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/change-password").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON).content(change.formatted("password123", "password123")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/change-password").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON).content(change.formatted("password123", "newSecret456")))
                .andExpect(status().isOk());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"patient@caretrail.io\",\"password\":\"password123\"}"))
                .andExpect(status().isUnauthorized());
        login("patient@caretrail.io", "newSecret456");

        // Forgot password: same answer for known and unknown emails, and the admin sees the request
        String forgot = "{\"email\":\"%s\"}";
        String known = mvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                .content(forgot.formatted("patient@caretrail.io"))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String unknown = mvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                .content(forgot.formatted("nobody@caretrail.io"))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(known).isEqualTo(unknown);

        String admin = login("admin@caretrail.io");
        JsonNode users = body(mvc.perform(get("/api/admin/users").header("Authorization", bearer(admin))));
        JsonNode patientRow = findByEmail(users, "patient@caretrail.io");
        assertThat(patientRow.get("passwordResetRequested").asBoolean()).isTrue();
        assertThat(users.toString()).doesNotContain("passwordHash").doesNotContain("$2a$");

        JsonNode reset = body(mvc.perform(post("/api/admin/users/" + patientRow.get("id").asLong() + "/reset-password")
                .header("Authorization", bearer(admin))).andExpect(status().isOk()));
        String temporary = reset.get("temporaryPassword").asText();
        assertThat(temporary).hasSize(10);
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"patient@caretrail.io\",\"password\":\"newSecret456\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"patient@caretrail.io\",\"password\":\"" + temporary + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.mustChangePassword").value(true));
        String temp = login("patient@caretrail.io", temporary);
        mvc.perform(post("/api/auth/change-password").header("Authorization", bearer(temp))
                        .contentType(MediaType.APPLICATION_JSON).content(change.formatted(temporary, "finalSecret789")))
                .andExpect(status().isOk());
        mvc.perform(get("/api/auth/me").header("Authorization", bearer(temp)))
                .andExpect(jsonPath("$.mustChangePassword").value(false));
    }

    @Test
    void appointmentBookingBlocksTakenSlotsAndOnlyAssignedDoctorConsults() throws Exception {
        String patient = login("patient@caretrail.io");
        String admin = login("admin@caretrail.io");

        // A second, approved doctor
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Dr. Sana Khan\",\"email\":\"sana@caretrail.io\",\"password\":\"password123\","
                                + "\"role\":\"DOCTOR\",\"specialty\":\"Cardiology\"}"))
                .andExpect(status().isCreated());
        JsonNode users = body(mvc.perform(get("/api/admin/users").header("Authorization", bearer(admin))));
        mvc.perform(post("/api/admin/users/" + findByEmail(users, "sana@caretrail.io").get("id").asLong() + "/approve")
                .header("Authorization", bearer(admin))).andExpect(status().isOk());
        String sana = login("sana@caretrail.io");
        String priya = login("doctor@caretrail.io");

        JsonNode doctors = body(mvc.perform(get("/api/doctors").header("Authorization", bearer(patient))).andExpect(status().isOk()));
        assertThat(doctors.size()).isEqualTo(2);
        long sanaId = -1;
        for (JsonNode d : doctors) {
            if ("Dr. Sana Khan".equals(d.get("fullName").asText())) {
                sanaId = d.get("id").asLong();
                assertThat(d.get("specialty").asText()).isEqualTo("Cardiology");
            }
        }

        String date = java.time.LocalDate.now().plusDays(3).toString();
        JsonNode slots = body(mvc.perform(get("/api/doctors/" + sanaId + "/slots").param("date", date)
                .header("Authorization", bearer(patient))).andExpect(status().isOk()));
        assertThat(slots.size()).isEqualTo(14);
        assertThat(slots.findValues("available")).allMatch(JsonNode::asBoolean);

        String book = "{\"policyId\":null,\"chiefComplaintTags\":[\"Chest Discomfort\"],\"doctorId\":" + sanaId
                + ",\"appointmentDate\":\"%s\",\"appointmentTime\":\"%s\"}";
        JsonNode booked = body(mvc.perform(post("/api/cases").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON).content(book.formatted(date, "10:30")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.doctor.fullName").value("Dr. Sana Khan"))
                .andExpect(jsonPath("$.appointmentAt").value(date + "T10:30:00"))
                .andExpect(jsonPath("$.timelineEvents[0].stageTitle").value("Appointment Booked")));
        long caseId = booked.get("id").asLong();

        // Same doctor + slot is taken; bad slots and dates are refused
        mvc.perform(post("/api/cases").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON).content(book.formatted(date, "10:30")))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/cases").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON).content(book.formatted(date, "13:00")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/cases").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(book.formatted(java.time.LocalDate.now().minusDays(1).toString(), "10:30")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/cases").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(book.formatted(java.time.LocalDate.now().plusDays(90).toString(), "10:30")))
                .andExpect(status().isBadRequest());
        slots = body(mvc.perform(get("/api/doctors/" + sanaId + "/slots").param("date", date).header("Authorization", bearer(patient))));
        for (JsonNode s : slots) {
            assertThat(s.get("available").asBoolean()).isEqualTo(!"10:30".equals(s.get("time").asText()));
        }

        // Only the assigned doctor has it in their queue and may consult
        JsonNode priyaCases = body(mvc.perform(get("/api/cases").header("Authorization", bearer(priya))));
        JsonNode sanaCases = body(mvc.perform(get("/api/cases").header("Authorization", bearer(sana))));
        assertThat(findById(priyaCases, caseId).get("awaitingMyAction").asBoolean()).isFalse();
        assertThat(findById(sanaCases, caseId).get("awaitingMyAction").asBoolean()).isTrue();
        mvc.perform(put("/api/cases/" + caseId + "/consultation").header("Authorization", bearer(priya))
                        .contentType(MediaType.APPLICATION_JSON).content(consultationJson()))
                .andExpect(status().isForbidden());

        // Cancelling frees the slot; a cancelled visit cannot be consulted or cancelled again
        mvc.perform(post("/api/cases/" + caseId + "/cancel").header("Authorization", bearer(sana))).andExpect(status().isForbidden());
        mvc.perform(post("/api/cases/" + caseId + "/cancel").header("Authorization", bearer(patient)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.timelineEvents[-1:].stageTitle").value("Appointment Cancelled"));
        mvc.perform(post("/api/cases/" + caseId + "/cancel").header("Authorization", bearer(patient))).andExpect(status().isConflict());
        mvc.perform(put("/api/cases/" + caseId + "/consultation").header("Authorization", bearer(sana))
                        .contentType(MediaType.APPLICATION_JSON).content(consultationJson()))
                .andExpect(status().isConflict());
        long rebooked = body(mvc.perform(post("/api/cases").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON).content(book.formatted(date, "10:30")))
                .andExpect(status().isCreated())).get("id").asLong();
        mvc.perform(put("/api/cases/" + rebooked + "/consultation").header("Authorization", bearer(sana))
                        .contentType(MediaType.APPLICATION_JSON).content(consultationJson()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("BILLING_PENDING"));
        mvc.perform(post("/api/cases/" + rebooked + "/cancel").header("Authorization", bearer(patient))).andExpect(status().isConflict());
    }

    @Test
    void patientProfileRoundTripsAndShowsOnCases() throws Exception {
        String patient = login("patient@caretrail.io");
        mvc.perform(get("/api/patients/me/profile").header("Authorization", bearer(patient)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.city").value("Bengaluru"))
                .andExpect(jsonPath("$.bloodGroup").value("B+"));

        mvc.perform(put("/api/patients/me/profile").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dateOfBirth\":\"1990-05-14\",\"gender\":\"MALE\",\"city\":\"Chennai\",\"state\":\"Tamil Nadu\","
                                + "\"bloodGroup\":\"O+\",\"allergies\":\"None\",\"emergencyContactName\":\"Ananya Sharma\","
                                + "\"emergencyContactRelation\":\"Spouse\",\"emergencyContactPhone\":\"+91 98450 55667\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.city").value("Chennai"))
                .andExpect(jsonPath("$.age").isNumber());

        mvc.perform(put("/api/patients/me/profile").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"bloodGroup\":\"Z+\"}"))
                .andExpect(status().isBadRequest());

        JsonNode cases = body(mvc.perform(get("/api/cases").header("Authorization", bearer(patient))).andExpect(status().isOk()));
        assertThat(cases.get(0).get("patientCity").asText()).isEqualTo("Chennai");
        mvc.perform(get("/api/cases/" + findCaseId(cases, "CT-2026-1001")).header("Authorization", bearer(patient)))
                .andExpect(jsonPath("$.patientProfile.bloodGroup").value("O+"));

        String doctor = login("doctor@caretrail.io");
        mvc.perform(put("/api/patients/me/profile").header("Authorization", bearer(doctor))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void selfPayVisitSkipsInsurerAndPatientPaysFullBill() throws Exception {
        String patient = login("patient@caretrail.io");
        String doctor = login("doctor@caretrail.io");
        String billing = login("billing@caretrail.io");
        String insurer = login("insurer@caretrail.io");

        JsonNode created = body(mvc.perform(post("/api/cases").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"policyId\":null,\"chiefComplaintTags\":[\"Stomach Infection\"]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.selfPay").value(true))
                .andExpect(jsonPath("$.policy").doesNotExist()));
        long caseId = created.get("id").asLong();

        mvc.perform(put("/api/cases/" + caseId + "/consultation").header("Authorization", bearer(doctor))
                        .contentType(MediaType.APPLICATION_JSON).content(consultationJson()))
                .andExpect(status().isOk());
        mvc.perform(post("/api/cases/" + caseId + "/billing").header("Authorization", bearer(billing))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"items\":[{\"category\":\"CONSULTATION\",\"description\":\"Specialist Consultation\",\"billedAmount\":800},"
                                + "{\"category\":\"LAB_TEST\",\"description\":\"CBC Blood Panel\",\"billedAmount\":1200}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SETTLED"))
                .andExpect(jsonPath("$.claim.claimNumber").value(org.hamcrest.Matchers.startsWith("SP-")))
                .andExpect(jsonPath("$.claim.totalApproved").value(0.0))
                .andExpect(jsonPath("$.claim.patientPayable").value(2000.00))
                .andExpect(jsonPath("$.claim.paymentStatus").value("BALANCE_DUE"));

        // Insurer never sees or touches self-pay visits
        JsonNode insurerCases = body(mvc.perform(get("/api/cases").header("Authorization", bearer(insurer))).andExpect(status().isOk()));
        assertThat(insurerCases.findValuesAsText("caseCode")).doesNotContain(created.get("caseCode").asText());
        mvc.perform(post("/api/claims/" + caseId + "/auto-check").header("Authorization", bearer(insurer)))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/cases/" + caseId).header("Authorization", bearer(insurer)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/cases/" + caseId).header("Authorization", bearer(billing)))
                .andExpect(status().isOk());

        mvc.perform(post("/api/claims/" + caseId + "/pay-balance").header("Authorization", bearer(patient)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.claim.paymentStatus").value("PAID_IN_FULL"));
    }

    @Test
    void selfPayVisitCanAttachInsuranceBeforeBillingOnly() throws Exception {
        String patient = login("patient@caretrail.io");
        String doctor = login("doctor@caretrail.io");
        String billing = login("billing@caretrail.io");
        JsonNode policies = body(mvc.perform(get("/api/policies/my").header("Authorization", bearer(patient))));
        long goldId = policies.get(0).get("id").asLong();

        long caseId = body(mvc.perform(post("/api/cases").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"chiefComplaintTags\":[\"High Fever\"]}"))
                .andExpect(status().isCreated())).get("id").asLong();
        mvc.perform(put("/api/cases/" + caseId + "/consultation").header("Authorization", bearer(doctor))
                        .contentType(MediaType.APPLICATION_JSON).content(consultationJson()))
                .andExpect(jsonPath("$.status").value("BILLING_PENDING"));

        mvc.perform(put("/api/cases/" + caseId + "/policy").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"policyId\":" + goldId + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.selfPay").value(false))
                .andExpect(jsonPath("$.policy.planName").value("ABC Gold Shield"))
                .andExpect(jsonPath("$.timelineEvents[-1:].stageTitle").value("Insurance Attached"));

        mvc.perform(post("/api/cases/" + caseId + "/billing").header("Authorization", bearer(billing))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"items\":[{\"category\":\"CONSULTATION\",\"description\":\"Specialist Consultation\",\"billedAmount\":800}]}"))
                .andExpect(jsonPath("$.status").value("CLAIM_SUBMITTED"))
                .andExpect(jsonPath("$.claim.claimNumber").value(org.hamcrest.Matchers.startsWith("CLM-")));

        // Too late to change insurance once the claim is submitted
        mvc.perform(put("/api/cases/" + caseId + "/policy").header("Authorization", bearer(patient))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"policyId\":null}"))
                .andExpect(status().isConflict());
    }

    private String login(String email) throws Exception {
        return login(email, "password123");
    }

    private String login(String email, String password) throws Exception {
        JsonNode node = body(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk()));
        return node.get("token").asText();
    }

    private JsonNode body(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    private static JsonNode findByEmail(JsonNode users, String email) {
        for (JsonNode u : users) {
            if (email.equals(u.get("email").asText())) {
                return u;
            }
        }
        throw new AssertionError("user " + email + " not found");
    }

    private static JsonNode findById(JsonNode cases, long id) {
        for (JsonNode c : cases) {
            if (c.get("id").asLong() == id) {
                return c;
            }
        }
        throw new AssertionError("case " + id + " not found");
    }

    private static long findCaseId(JsonNode cases, String code) {
        for (JsonNode c : cases) {
            if (code.equals(c.get("caseCode").asText())) {
                return c.get("id").asLong();
            }
        }
        throw new AssertionError("case " + code + " not found");
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    private static String consultationJson() {
        return "{\"diagnosisCode\":\"J06.9\",\"diagnosisTitle\":\"Acute Upper Respiratory Infection\","
                + "\"prescribedProcedures\":[\"CBC Blood Panel\",\"Chest X-Ray\"],\"careMode\":\"OPD\","
                + "\"medications\":\"Paracetamol 650mg SOS\",\"doctorNotes\":\"Acute febrile URI.\",\"medicallyNecessary\":true}";
    }
}
