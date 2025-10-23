import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";
import {
  createOffer,
  listOffers,
  tonChainInfo,
  getOfferById,
  setDefaultDeadlines,
} from "./routes/offers";
import { getUserByAddress, upsertUser } from "./routes/users";
import {
  listOrders,
  createOrder,
  getOrderById,
  updateOrder,
} from "./routes/orders";
import {
  applyToOffer,
  getApplicationsByOffer,
  selectExecutor,
  getApplicationsByFreelancer,
  getApplicationsByCreator,
} from "./routes/applications";
import { listMessages, createMessage } from "./routes/messages";
import { listInboxByThread, postInboxItem } from "./routes/inbox";
import { getConversation, listConversations } from "./routes/conversations";
import { stream } from "./routes/stream";
import { postTyping } from "./routes/chat-typing";
import { postInboxRead } from "./routes/inbox-read";
import {
  getContractConfig,
  getCreateOrderTransactionParams,
  getCustomerDepositTransactionParams,
  getExecutorDepositTransactionParams,
  getCompleteOrderTransactionParams,
  getCancelOrderTransactionParams,
  getOrderDepositInfo,
  updateOrderContractAddress,
  getOrderContractAddress,
} from "./routes/order-contracts";

import {
  PING_MESSAGE,
  TON_API_BASE,
  CORS_ORIGIN,
  TON_MAIN_CONTRACT_ADDRESS,
  TON_SERVICE_ADDRESS,
} from "./config";
import { initTonContractConfig } from "./lib/ton-contracts";
import { resetDatabase, setDefaultDeadlinesAdmin } from "./routes/admin";
import { handleTelegramWebhook } from "./routes/telegram";
import { ensureSelfChat } from "./routes/chat";

export function createServer() {
  const app = express();

  // Initialize TON Contracts config (if available)
  if (TON_MAIN_CONTRACT_ADDRESS) {
    try {
      initTonContractConfig({
        mainContractAddress: TON_MAIN_CONTRACT_ADDRESS,
        serviceAddress: TON_SERVICE_ADDRESS,
      });
      console.log("[Server] TON Contracts initialized");
    } catch (e) {
      console.warn("[Server] Failed to initialize TON Contracts:", e);
    }
  }

  // Middleware
  const origins = (CORS_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const corsOptions = origins.length ? { origin: origins } : { origin: true };
  app.use(cors(corsOptions));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Example API routes
  app.get("/api/ping", (_req, res) => {
    res.json({ message: PING_MESSAGE });
  });

  app.get("/api/demo", handleDemo);

  // Users API
  app.post("/api/users/upsert", upsertUser);
  app.get("/api/users/:address", getUserByAddress);

  // Offers API
  app.get("/api/offers", listOffers);
  app.get("/api/offers/:id", getOfferById);
  app.post("/api/offers", createOffer);
  app.post("/api/offers/migrate/set-default-deadlines", setDefaultDeadlines);

  // Applications API (specific routes before parameterized ones)
  app.get("/api/applications/freelancer", getApplicationsByFreelancer);
  app.get("/api/applications/creator", getApplicationsByCreator);
  app.post("/api/applications/select", selectExecutor);
  app.get("/api/applications/offer/:offerId", getApplicationsByOffer);
  app.post("/api/applications", applyToOffer);

  // Orders API
  app.get("/api/orders", listOrders);
  app.post("/api/orders", createOrder);
  app.get("/api/orders/:id", getOrderById);
  app.patch("/api/orders/:id", updateOrder);

  // Order Contracts API (TON smart contracts)
  app.get("/api/orders/contracts/config", getContractConfig);
  app.post(
    "/api/orders/contracts/create-params",
    getCreateOrderTransactionParams,
  );
  app.get("/api/orders/:orderId/deposit-info", getOrderDepositInfo);
  app.get("/api/orders/:orderId/contract-address", getOrderContractAddress);
  app.put("/api/orders/:orderId/contract-address", updateOrderContractAddress);
  app.post(
    "/api/orders/:orderId/customer-deposit-params",
    getCustomerDepositTransactionParams,
  );
  app.post(
    "/api/orders/:orderId/executor-deposit-params",
    getExecutorDepositTransactionParams,
  );
  app.post(
    "/api/orders/:orderId/complete-params",
    getCompleteOrderTransactionParams,
  );
  app.post(
    "/api/orders/:orderId/cancel-params",
    getCancelOrderTransactionParams,
  );

  // Messages API (legacy chat compatibility)
  app.get("/api/messages", listMessages);
  app.post("/api/messages", createMessage);

  // Chat typing indicator
  app.post("/api/chat/typing", postTyping);

  // Inbox API
  app.get("/api/inbox", listInboxByThread);
  app.post("/api/inbox", postInboxItem);
  app.post("/api/inbox/read", postInboxRead);

  // Realtime stream (SSE)
  app.get("/api/stream", stream);

  // Conversation API
  app.get("/api/conversations", listConversations);
  app.get("/api/conversations/:id", getConversation);

  // Chat helpers
  app.post("/api/chat/self", ensureSelfChat);

  // TON chain info proxy
  app.get("/api/ton/info", tonChainInfo);

  // Telegram bot webhook
  app.post("/api/telegram/webhook", handleTelegramWebhook);

  // Admin
  app.post("/api/admin/reset", resetDatabase);
  app.post("/api/admin/set-default-deadlines", setDefaultDeadlinesAdmin);

  // Serve TonConnect manifest with CORS to satisfy wallets
  app.get("/tonconnect-manifest.json", async (req, res) => {
    try {
      const base = `${req.protocol}://${req.get("host")}`;
      const origin = base.replace(/\/$/, "");
      const tonServer = (TON_API_BASE || "").replace(/\/$/, "");

      const manifest = {
        manifestVersion: "1.1",
        url: base,
        name: "FreelTON",
        iconUrl: `${base}/placeholder.svg`,
        termsOfUseUrl: `${base}/terms`,
        privacyPolicyUrl: `${base}/privacy`,
        ton: {
          default: {
            name: "TON",
            description: "TON blockchain",
            servers: [{ name: "tonapi", url: tonServer }],
          },
        },
      };
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.json(manifest);
    } catch (e) {
      res.status(500).json({ error: "manifest build error" });
    }
  });

  // Also expose manifest under /api for Vercel rewrites
  app.get("/api/ton/manifest", async (req, res) => {
    try {
      const base = `${req.protocol}://${req.get("host")}`;
      const tonServer = (TON_API_BASE || "").replace(/\/$/, "");
      const manifest = {
        manifestVersion: "1.1",
        url: base,
        name: "FreelTON",
        iconUrl: `${base}/placeholder.svg`,
        termsOfUseUrl: `${base}/terms`,
        privacyPolicyUrl: `${base}/privacy`,
        ton: {
          default: {
            name: "TON",
            description: "TON blockchain",
            servers: [{ name: "tonapi", url: tonServer }],
          },
        },
      };
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.json(manifest);
    } catch (e) {
      res.status(500).json({ error: "manifest build error" });
    }
  });

  // Serve placeholder icon with CORS
  app.get("/placeholder.svg", async (_req, res) => {
    try {
      const path = await import("path");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.sendFile(path.resolve(process.cwd(), "public/placeholder.svg"));
    } catch (e) {
      res.status(404).end();
    }
  });

  // Icon PNG for wallets (used by manifest when needed)
  app.get("/api/icon.png", async (_req, res) => {
    try {
      const r = await fetch("https://via.placeholder.com/180.png");
      const buf = Buffer.from(await r.arrayBuffer());
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.status(200).send(buf);
    } catch (e) {
      res.status(500).end();
    }
  });

  // Generic error handler (avoid leaking internals)
  app.use((err: any, _req: any, res: any, _next: any) => {
    console.error("Unhandled error:", err);
    res.status(500).json({ error: "internal_error" });
  });

  return app;
}
