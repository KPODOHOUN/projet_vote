import { Body, Controller, Get, Param, Post, Res } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { Response } from "express";
import * as QRCode from "qrcode";
import { env } from "../config/env";
import { CagnottesService } from "./cagnottes.service";

/** Parcours public : page de la cagnotte, QR code, contribution sans compte et suivi du paiement. */
@Controller("public/cagnottes")
export class CagnottesPublicController {
  constructor(private readonly cagnottes: CagnottesService) {}

  @Post("contribution-status")
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  status(@Body() body: unknown) {
    return this.cagnottes.contributionStatus(body);
  }

  @Get(":slug")
  @Throttle({ default: { ttl: 60_000, limit: 120 } })
  view(@Param("slug") slug: string) {
    return this.cagnottes.publicView(slug);
  }

  @Get(":slug/qr")
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  async qr(@Param("slug") slug: string, @Res() res: Response) {
    const cagnotte = await this.cagnottes.publicView(slug);
    const url = `${env.APP_PUBLIC_URL.replace(/\/+$/, "")}/cagnotte/${encodeURIComponent(cagnotte.slug)}`;
    const png = await QRCode.toBuffer(url, { type: "png", margin: 2, width: 600, color: { dark: "#0f172a", light: "#ffffff" } });
    res.set({
      "Content-Type": "image/png",
      "Content-Length": png.length.toString(),
      "Cache-Control": "public, max-age=3600"
    });
    res.send(png);
  }

  @Post(":slug/contribute")
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  contribute(@Param("slug") slug: string, @Body() body: unknown) {
    return this.cagnottes.contribute(slug, body);
  }
}
