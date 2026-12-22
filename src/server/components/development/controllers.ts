/* eslint-disable @typescript-eslint/no-misused-promises */
import { exec } from "child_process";
import { timingSafeEqual } from "crypto";
import type { Request, Response } from "express";
import { UserRoles } from "server/models/types";
import { NOTIFY } from "server/config";
import { createUser, updateUser, findUserByEmail } from "server/models/user";
import { logger } from "server/services/logger";

export function deployDb(req: Request, res: Response): void {
  req.setTimeout(5 * 60 * 1000);

  exec("npm run prisma:deploy", (error, stdout, stderr) => {
    res.send({ error, stdout, stderr });
  });
}

export function resetDb(req: Request, res: Response): void {
  exec("npm run prisma:reset", (error, stdout, stderr) => {
    res.send({ error, stdout, stderr });
  });
}

export async function promoteUser(req: Request, res: Response): Promise<void> {
  const { email, key } = req.body ?? {};
  const expectedKey = NOTIFY.apiKey ?? "";
  const providedKey = typeof key === "string" ? Buffer.from(key, "utf8") : Buffer.alloc(0);
  const expectedKeyBytes = Buffer.from(expectedKey, "utf8");

  if (
    typeof email === "string" &&
    expectedKeyBytes.length > 0 &&
    providedKey.length === expectedKeyBytes.length &&
    timingSafeEqual(providedKey, expectedKeyBytes)
  ) {
    const user = await findUserByEmail(email);

    try {
      if (user !== undefined) {
        await updateUser(email, {
          jsonData: {
            roles: [UserRoles.Administrator],
          },
        });
        res.send("Update OK");
      } else {
        await createUser({
          email: `${email}`,
          jsonData: {
            roles: [UserRoles.Administrator],
          },
        });
        res.send("Create OK");
      }
    } catch (error) {
      logger.error("Unable to promote user", error);
      res.status(500).send("Unable to promote user");
    }
  } else {
    res.status(400).type("text/plain").set("X-Content-Type-Options", "nosniff").send("Invalid request");
  }
}
