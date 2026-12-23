-- Storage-bucket voor werkbon-foto's (werkbonnen, meldingen, inkoop).
-- Privé bucket: alleen ingelogde medewerkers (elke rol) kunnen lezen/schrijven,
-- toegang verder via ondertekende URL's vanuit de app.

INSERT INTO storage.buckets (id, name, public)
VALUES ('werkbon-fotos', 'werkbon-fotos', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "werkbon: ingelogde medewerkers lezen foto's"
ON storage.objects FOR SELECT
USING (bucket_id = 'werkbon-fotos' AND werkbon.huidige_rol() IS NOT NULL);

CREATE POLICY "werkbon: ingelogde medewerkers uploaden foto's"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'werkbon-fotos' AND werkbon.huidige_rol() IS NOT NULL);
