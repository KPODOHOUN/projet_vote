-- Ajout du prestataire de paiement SEBPAY à l'enum PaymentProvider.
-- Trois colonnes portent cet enum : Tenant.provider et Event.provider (NULL =
-- « hérite »), PaymentTransaction.provider (NOT NULL). On conserve nullabilité
-- et défauts d'origine.
ALTER TABLE `Tenant`
  MODIFY `provider` ENUM('FEEXPAY', 'KKIAPAY', 'FEDAPAY', 'SEBPAY') NULL;

ALTER TABLE `Event`
  MODIFY `provider` ENUM('FEEXPAY', 'KKIAPAY', 'FEDAPAY', 'SEBPAY') NULL;

ALTER TABLE `PaymentTransaction`
  MODIFY `provider` ENUM('FEEXPAY', 'KKIAPAY', 'FEDAPAY', 'SEBPAY') NOT NULL;
