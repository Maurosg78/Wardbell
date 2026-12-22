DROP TABLE IF EXISTS audit_event, notification_attempt, bell_request, status_event, device,
  companion_access, claim_request, claim_token, contact, patient_authorization, case_key,
  patient_case, workstation, staff_user, variable_option, catalog_status, clinic CASCADE;
DROP FUNCTION IF EXISTS audit_event_append_only();
DROP FUNCTION IF EXISTS contact_limit();
