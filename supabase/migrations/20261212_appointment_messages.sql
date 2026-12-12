-- Persistent Doctor-Patient Appointment Chat Messages
CREATE TABLE IF NOT EXISTS public.appointment_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('doctor', 'user')),
  sender_name TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointment_messages_appt_created
  ON public.appointment_messages(appointment_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_appointment_messages_sender_id
  ON public.appointment_messages(sender_id);

ALTER TABLE public.appointment_messages ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.appointment_messages TO authenticated;

-- Only participants of the appointment (the patient or doctor) can read messages
CREATE POLICY "Appointment participants can view chat messages"
ON public.appointment_messages FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.appointments a
    WHERE a.id = appointment_id
      AND (
        a.patient_id = (select auth.uid()) OR
        a.doctor_id = (select auth.uid()) OR
        EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = (select auth.uid()) AND p.role = 'doctor'
        )
      )
  )
);

-- Only participants of a booked/accepted appointment can send messages
CREATE POLICY "Appointment participants can send chat messages"
ON public.appointment_messages FOR INSERT
TO authenticated
WITH CHECK (
  sender_id = (select auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.appointments a
    WHERE a.id = appointment_id
      AND a.status IN ('pending', 'accepted')
      AND (
        a.patient_id = (select auth.uid()) OR
        a.doctor_id = (select auth.uid()) OR
        EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = (select auth.uid()) AND p.role = 'doctor'
        )
      )
  )
);
