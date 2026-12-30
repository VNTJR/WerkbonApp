-- leveranciers had alleen SELECT -- de lijst is nu leeg en er bestaat nog
-- geen beheerscherm voor kantoor, dus het veld moet zelf een nieuwe
-- leverancier kunnen aanmaken bij het registreren van een bon.
GRANT INSERT ON werkbon.leveranciers TO authenticated;
CREATE POLICY "leverancier toevoegen" ON werkbon.leveranciers FOR INSERT
  WITH CHECK (werkbon.huidige_rol() IS NOT NULL);
