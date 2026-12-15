package com.caretrail.service;

import com.caretrail.dto.response.CatalogOptionsDTO;
import com.caretrail.dto.response.DiagnosisOptionDTO;
import com.caretrail.dto.response.TariffItemDTO;
import com.caretrail.entity.enums.BillCategory;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

/**
 * Single source of truth for every pre-seeded dropdown / chip catalog used by the UI and the state machine.
 */
@Service
public class CatalogService {

    public static final String HOSPITAL_NAME = "ABC General Hospital";

    public static final List<String> SYMPTOM_TAGS = List.of(
            "High Fever", "Chest Discomfort", "Abdominal Pain", "Fracture / Sprain",
            "Persistent Cough", "Routine Diabetic Check", "Dizziness / BP Spike", "Stomach Infection");

    public static final List<DiagnosisOptionDTO> DIAGNOSES = List.of(
            new DiagnosisOptionDTO("J06.9", "Acute Upper Respiratory Infection"),
            new DiagnosisOptionDTO("K35.80", "Acute Appendicitis"),
            new DiagnosisOptionDTO("I10", "Essential (Primary) Hypertension"),
            new DiagnosisOptionDTO("E11.9", "Type 2 Diabetes Mellitus"),
            new DiagnosisOptionDTO("S52.50", "Fracture of Lower End of Radius"),
            new DiagnosisOptionDTO("A09", "Infectious Gastroenteritis"));

    public static final List<String> PROCEDURES = List.of(
            "CBC Blood Panel", "Chest X-Ray", "Abdominal Ultrasound", "ECG (12-Lead)",
            "HbA1c & Lipid Profile", "IV Fluid Therapy", "Orthopedic Cast Immobilization", "Minor Surgical Dressing");

    public static final List<TariffItemDTO> TARIFF_ITEMS = List.of(
            tariff("Specialist Consultation", BillCategory.CONSULTATION, 800),
            tariff("CBC Blood Panel", BillCategory.LAB_TEST, 1200),
            tariff("HbA1c & Lipid Profile", BillCategory.LAB_TEST, 1800),
            tariff("Chest X-Ray", BillCategory.RADIOLOGY, 900),
            tariff("Abdominal Ultrasound", BillCategory.RADIOLOGY, 2500),
            tariff("ECG (12-Lead)", BillCategory.PROCEDURE, 600),
            tariff("Daycare / Ward Bed Charges", BillCategory.ROOM_CHARGE, 3500),
            tariff("Pharmacy & Medical Consumables", BillCategory.PHARMACY, 1450));

    public static final String REASON_COVERED_FULL = "Covered 100% — Medically necessary under active policy";
    public static final String REASON_COPAY_10 = "10% Policy Co-pay deducted per plan terms";
    public static final String REASON_COPAY_20 = "20% Policy Co-pay deducted per plan terms";
    public static final String REASON_SUBLIMIT = "Diagnostic / Room rent sub-limit cap applied";
    public static final String REASON_NON_MEDICAL = "Non-medical consumables / toiletries excluded";
    public static final String REASON_WAITING_PERIOD = "Pre-existing condition waiting period applies";
    public static final String REASON_UNSUBSTANTIATED = "Unsubstantiated charge — missing clinical note";

    public static final List<String> ADJUDICATION_REASONS = List.of(
            REASON_COVERED_FULL, REASON_COPAY_10, REASON_COPAY_20, REASON_SUBLIMIT,
            REASON_NON_MEDICAL, REASON_WAITING_PERIOD, REASON_UNSUBSTANTIATED);

    public static final List<String> VERIFICATION_CATEGORIES = List.of(
            "Confirm Diagnostic Lab Reference ID",
            "Verify Inpatient / Daycare Admission Justification",
            "Confirm Policyholder KYC & Member ID",
            "Verify Pharmacy Batch & Prescription Reference",
            "Confirm No Prior Injury / Third-Party Liability");

    public static final List<String> BLOOD_GROUPS = List.of("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-");

    public static final String DEFAULT_SPECIALTY = "General Medicine";

    /** Doctor specialties offered at ABC General Hospital. */
    public static final List<String> SPECIALTIES = List.of(
            DEFAULT_SPECIALTY, "Orthopedics", "Cardiology", "Gastroenterology", "Endocrinology (Diabetes)", "Pediatrics");

    /** 30-minute appointment slots: 09:00 to 12:30 and 14:00 to 16:30 (lunch break 13:00 to 14:00). */
    public static final List<String> APPOINTMENT_SLOTS = List.of(
            "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30",
            "14:00", "14:30", "15:00", "15:30", "16:00", "16:30");

    /** Appointments can be booked from today up to this many days ahead. */
    public static final int MAX_BOOKING_DAYS_AHEAD = 30;

    private static TariffItemDTO tariff(String description, BillCategory category, int price) {
        return new TariffItemDTO(description, category, BigDecimal.valueOf(price).setScale(2));
    }

    public CatalogOptionsDTO getOptions() {
        return new CatalogOptionsDTO(HOSPITAL_NAME, SYMPTOM_TAGS, DIAGNOSES, PROCEDURES, TARIFF_ITEMS,
                ADJUDICATION_REASONS, VERIFICATION_CATEGORIES, BLOOD_GROUPS, SPECIALTIES, APPOINTMENT_SLOTS,
                MAX_BOOKING_DAYS_AHEAD);
    }

    public boolean isSpecialty(String specialty) {
        return SPECIALTIES.contains(specialty);
    }

    public boolean isAppointmentSlot(String time) {
        return APPOINTMENT_SLOTS.contains(time);
    }

    public boolean isBloodGroup(String bloodGroup) {
        return BLOOD_GROUPS.contains(bloodGroup);
    }

    public Optional<DiagnosisOptionDTO> findDiagnosis(String code) {
        return DIAGNOSES.stream().filter(d -> d.code().equalsIgnoreCase(code)).findFirst();
    }

    public boolean isSymptomTag(String tag) {
        return SYMPTOM_TAGS.contains(tag);
    }

    public boolean isProcedure(String procedure) {
        return PROCEDURES.contains(procedure);
    }

    public boolean isVerificationCategory(String category) {
        return VERIFICATION_CATEGORIES.contains(category);
    }

    /** Standard reason code for a given co-pay percentage (falls back to the same wording for other plans). */
    public static String copayReason(int copayPercentage) {
        if (copayPercentage == 10) {
            return REASON_COPAY_10;
        }
        if (copayPercentage == 20) {
            return REASON_COPAY_20;
        }
        return copayPercentage + "% Policy Co-pay deducted per plan terms";
    }
}
