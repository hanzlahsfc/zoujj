-- V0.2.2: normalise legacy "Self" relationship values to the form's "Myself" label.
-- ("My Client" is an admin-only option enforced in app code, no schema change needed.)
update public.profiles set relationship = 'Myself' where relationship = 'Self';
