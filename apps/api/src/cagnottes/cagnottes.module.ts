import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { NotificationsCoreModule } from "../notifications/notifications-core.module";
import { OffersModule } from "../offers/offers.module";
import { PaymentsModule } from "../payments/payments.module";
import { CagnottesPublicController } from "./cagnottes-public.controller";
import { CagnottesController } from "./cagnottes.controller";
import { CagnottesService } from "./cagnottes.service";

/**
 * Module SHADOMA Cagnotte : cagnottes en ligne. Réutilise l'encaissement
 * (PaymentsModule : agrégateur, vérification serveur, réconciliation), le
 * portefeuille et les retraits (OffersModule) et les notifications existants.
 */
@Module({
  imports: [AuthModule, PaymentsModule, OffersModule, NotificationsCoreModule],
  controllers: [CagnottesController, CagnottesPublicController],
  providers: [CagnottesService]
})
export class CagnottesModule {}
