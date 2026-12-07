import { Body, Controller, Get, Param, Patch, Post, Res, UseGuards } from "@nestjs/common";
import { CagnotteStatus, UserRole } from "@prisma/client";
import { Response } from "express";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import type { AuthUser } from "../auth/auth.types";
import { CagnottesService } from "./cagnottes.service";

/** Comptes qui gèrent des cagnottes : l'équipe consulte, le propriétaire modifie et clôture. */
const CAGNOTTE_ROLES = [UserRole.PLATFORM_ADMIN, UserRole.ORGANIZER_OWNER, UserRole.ORGANIZER_STAFF] as const;

@Controller("cagnottes")
@UseGuards(AuthGuard, RolesGuard)
export class CagnottesController {
  constructor(private readonly cagnottes: CagnottesService) {}

  @Get()
  @Roles(...CAGNOTTE_ROLES)
  list(@CurrentUser() user: AuthUser) {
    return this.cagnottes.list(user);
  }

  @Get("settings")
  @Roles(...CAGNOTTE_ROLES)
  async settings() {
    return this.cagnottes.rates();
  }

  @Post()
  @Roles(...CAGNOTTE_ROLES)
  create(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.cagnottes.create(user, body);
  }

  @Get(":id")
  @Roles(...CAGNOTTE_ROLES)
  get(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.cagnottes.get(user, id);
  }

  @Patch(":id")
  @Roles(...CAGNOTTE_ROLES)
  update(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: unknown) {
    return this.cagnottes.update(user, id, body);
  }

  @Post(":id/close")
  @Roles(...CAGNOTTE_ROLES)
  close(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.cagnottes.setStatus(user, id, CagnotteStatus.CLOSED);
  }

  @Post(":id/reopen")
  @Roles(...CAGNOTTE_ROLES)
  reopen(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.cagnottes.setStatus(user, id, CagnotteStatus.ACTIVE);
  }

  @Get(":id/report.csv")
  @Roles(...CAGNOTTE_ROLES)
  async report(@CurrentUser() user: AuthUser, @Param("id") id: string, @Res() res: Response) {
    const { filename, csv } = await this.cagnottes.reportCsv(user, id);
    res.set({
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
      "Cache-Control": "no-store"
    });
    res.send(csv);
  }
}
