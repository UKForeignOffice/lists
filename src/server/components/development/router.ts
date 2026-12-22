/* eslint-disable @typescript-eslint/no-misused-promises */
import express, { type RequestHandler } from "express";
import { deployDb, resetDb, promoteUser } from "./controllers";
import { ensureAuthenticated, ensureUserIsAdministrator } from "server/components/auth";
import { developmentRoutes } from "./routes";
import { isLocalHost, isProd } from "server/config";

export const developmentRouter = express.Router();

developmentRouter.get("/development{/*path}", ensureAuthenticated);

// deploy db to apply future database migration changes
developmentRouter.get(developmentRoutes.deployDb, deployDb);

if (isLocalHost) {
  developmentRouter.get(developmentRoutes.resetDb, resetDb);
}

if (isLocalHost && !isProd) {
  const ensureLoopback: RequestHandler = (req, res, next) => {
    const loopbackAddresses = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];
    if (!loopbackAddresses.includes(req.socket.remoteAddress ?? "") || !loopbackAddresses.includes(req.ip ?? "")) {
      res.sendStatus(403);
      return;
    }
    next();
  };
  developmentRouter.post(
    developmentRoutes.promoteUser,
    ensureLoopback,
    ensureAuthenticated,
    ensureUserIsAdministrator,
    promoteUser
  );
}
