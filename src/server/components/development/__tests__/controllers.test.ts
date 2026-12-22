import childProcess from "child_process";
import cookieParser from "cookie-parser";
import csrf from "csurf";
import express from "express";
import session from "express-session";
import request from "supertest";
import { NOTIFY } from "server/config";
import { createUser, findUserByEmail } from "server/models/user";
import { developmentRouter } from "../router";
import { resetDb, deployDb, promoteUser } from "../controllers";

jest.unmock("crypto");
jest.mock("server/config", () => ({
  ...jest.requireActual("server/config"),
  isLocalHost: true,
  isProd: false,
}));
jest.mock("server/models/user", () => ({
  createUser: jest.fn(),
  updateUser: jest.fn(),
  findUserByEmail: jest.fn(),
}));

describe("Development controllers", () => {
  let req: any;
  let res: any;

  beforeEach(() => {
    req = {
      setTimeout: jest.fn(),
      params: {
        reference: "123ABC",
      },
      query: {},
      body: {},
    };
    res = {
      status: jest.fn().mockReturnThis(),
      send: jest.fn(),
    };
  });

  describe("deployDb", () => {
    it("invokes npm run prisma:deploy and responds correctly", () => {
      const spy = jest.spyOn(childProcess, "exec").mockImplementation(jest.fn());

      deployDb(req, res);
      // @ts-expect-error
      spy.mock.calls[0][1]("error", "stdout", "stderr");

      expect(req.setTimeout).toHaveBeenCalledWith(300000);
      expect(spy.mock.calls[0][0]).toEqual("npm run prisma:deploy");
      expect(res.send).toHaveBeenCalledWith({
        error: "error",
        stdout: "stdout",
        stderr: "stderr",
      });
    });
  });


  describe("resetDb", () => {
    it("invokes npm run prisma:reset and responds correctly", () => {
      const spy = jest.spyOn(childProcess, "exec").mockImplementation(jest.fn());

      resetDb(req, res);
      // @ts-expect-error
      spy.mock.calls[0][1]("error", "stdout", "stderr");

      expect(spy.mock.calls[0][0]).toEqual("npm run prisma:reset");
      expect(res.send).toHaveBeenCalledWith({
        error: "error",
        stdout: "stdout",
        stderr: "stderr",
      });
    });
  });

  describe("promoteUser", () => {
    it("does not reflect submitted markup or reveal key validity", async () => {
      const app = express();
      app.use(express.json());
      app.post("/", promoteUser);
      const email = '<script>alert("xss")</script>';

      const response = await request(app).post("/").send({ email, key: "invalid" });

      expect(response.status).toBe(400);
      expect(response.headers["content-type"]).toMatch(/^text\/plain(?:;|$)/);
      expect(response.headers["x-content-type-options"]).toBe("nosniff");
      expect(response.text).toBe("Invalid request");
      expect(findUserByEmail).not.toHaveBeenCalled();
    });
  });
});

describe("promotion route", () => {
  function createApp(authenticated = true, administrator = true) {
    const app = express();
    app.use(
      express.json(),
      cookieParser(),
      session({ secret: "test-session-secret", resave: false, saveUninitialized: false })
    );
    app.use(csrf({ cookie: true }));
    app.use((req, _res, next) => {
      req.isAuthenticated = () => authenticated;
      Object.defineProperty(req, "user", { value: { isAdministrator: administrator }, configurable: true });
      next();
    });
    app.get("/test-token", (req, res) => res.json({ token: req.csrfToken() }));
    app.use(developmentRouter);
    return app;
  }

  it("does not permit GET requests to promote users", async () => {
    const response = await request(createApp()).get("/development/promote-user");
    expect(response.status).toBe(404);
    expect(findUserByEmail).not.toHaveBeenCalled();
  });

  it("requires a CSRF token", async () => {
    const response = await request(createApp()).post("/development/promote-user").send({
      email: "person@fcdo.gov.uk",
      key: NOTIFY.apiKey,
    });
    expect(response.status).toBe(403);
    expect(findUserByEmail).not.toHaveBeenCalled();
  });

  it.each([
    [false, false],
    [true, false],
  ])("rejects users without administrator access (authenticated=%s)", async (authenticated, administrator) => {
    const agent = request.agent(createApp(authenticated, administrator));
    const token = (await agent.get("/test-token")).body.token;
    const response = await agent
      .post("/development/promote-user")
      .set("CSRF-Token", token)
      .send({ email: "person@fcdo.gov.uk", key: NOTIFY.apiKey });

    expect(response.status).toBe(authenticated ? 405 : 302);
    expect(findUserByEmail).not.toHaveBeenCalled();
  });

  it.each(["invalid", NOTIFY.apiKey.slice(0, -1), "x".repeat(NOTIFY.apiKey.length), "", ["invalid"]])(
    "rejects an incorrect or partial key",
    async (key) => {
      const agent = request.agent(createApp());
      const token = (await agent.get("/test-token")).body.token;
      const response = await agent
        .post("/development/promote-user")
        .set("CSRF-Token", token)
        .send({ email: "person@fcdo.gov.uk", key });

      expect(response.status).toBe(400);
      expect(response.text).toBe("Invalid request");
      expect(findUserByEmail).not.toHaveBeenCalled();
    }
  );

  it("rejects an empty configured key", async () => {
    const originalKey = NOTIFY.apiKey;
    NOTIFY.apiKey = "";
    try {
      const agent = request.agent(createApp());
      const token = (await agent.get("/test-token")).body.token;
      const response = await agent
        .post("/development/promote-user")
        .set("CSRF-Token", token)
        .send({ email: "person@fcdo.gov.uk", key: "" });

      expect(response.status).toBe(400);
      expect(findUserByEmail).not.toHaveBeenCalled();
    } finally {
      NOTIFY.apiKey = originalKey;
    }
  });

  it("accepts the complete key for an administrator with a CSRF token", async () => {
    const agent = request.agent(createApp());
    const token = (await agent.get("/test-token")).body.token;
    const response = await agent
      .post("/development/promote-user")
      .set("CSRF-Token", token)
      .send({ email: "person@fcdo.gov.uk", key: NOTIFY.apiKey });

    expect([response.status, response.text]).toEqual([200, "Create OK"]);
    expect(findUserByEmail).toHaveBeenCalledWith("person@fcdo.gov.uk");
    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: "person@fcdo.gov.uk", jsonData: { roles: ["Administrator"] } })
    );
  });

  it("rejects a non-loopback client even through a trusted proxy", async () => {
    const app = createApp();
    app.set("trust proxy", true);
    const agent = request.agent(app);
    const token = (await agent.get("/test-token")).body.token;
    const response = await agent
      .post("/development/promote-user")
      .set("CSRF-Token", token)
      .set("X-Forwarded-For", "192.0.2.1")
      .send({ email: "person@fcdo.gov.uk", key: NOTIFY.apiKey });

    expect(response.status).toBe(403);
    expect(findUserByEmail).not.toHaveBeenCalled();
  });

  it("does not register the route in production even when localhost is configured", async () => {
    jest.resetModules();
    let productionRouter: express.Router | undefined;
    jest.isolateModules(() => {
      jest.doMock("server/config", () => ({
        ...jest.requireActual("server/config"),
        isLocalHost: true,
        isProd: true,
      }));
      productionRouter = require("../router").developmentRouter;
    });
    const app = express();
    app.use(productionRouter!);

    const response = await request(app).post("/development/promote-user");
    expect(response.status).toBe(404);
    expect(findUserByEmail).not.toHaveBeenCalled();
  });
});
