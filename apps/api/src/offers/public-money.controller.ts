import { Controller, Get } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { OfferSettingsService } from "./offer-settings.service";

/** Règles d'argent en vigueur, lues par la page publique /pricing. Lecture seule, sans compte. */
@Controller("public/money-rules")
export class PublicMoneyController {
  constructor(private readonly offerSettings: OfferSettingsService) {}

  @Get()
  @Throttle({ default: { ttl: 60_000, limit: 120 } })
  rules() {
    return this.offerSettings.getPublicMoneyRules();
  }
}
