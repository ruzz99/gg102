import type { RequestHandler } from "express";
import { prisma } from "../lib/prisma";
import {
  getTransactionParams,
  calculateRequiredDeposits,
  validateAddress,
  normalizeAddress,
  getMainContractAddress,
} from "../lib/ton-contracts";

/**
 * Получить конфиг контракта (адрес главного контракта)
 */
export const getContractConfig: RequestHandler = async (req, res) => {
  try {
    const mainContractAddress = getMainContractAddress().toString();
    res.json({ mainContractAddress });
  } catch (e) {
    console.error("getContractConfig error:", e);
    res.status(500).json({ error: "internal_error" });
  }
};

/**
 * Получить параметры транзакции для создания заказа
 */
export const getCreateOrderTransactionParams: RequestHandler = async (
  req,
  res,
) => {
  try {
    const { amount, customerAddress } = req.body;

    if (!amount || !customerAddress) {
      return res.status(400).json({ error: "amount and customerAddress required" });
    }

    if (!validateAddress(customerAddress)) {
      return res.status(400).json({ error: "invalid_address" });
    }

    const params = getTransactionParams({
      type: "create_order",
      amount,
      customerAddress,
    });

    res.json({ params });
  } catch (e) {
    console.error("getCreateOrderTransactionParams error:", e);
    res.status(500).json({ error: "internal_error" });
  }
};

/**
 * Получить параметры транзакции для депозита заказчика
 */
export const getCustomerDepositTransactionParams: RequestHandler = async (
  req,
  res,
) => {
  try {
    const { orderId } = req.params;
    const { amount } = req.body;

    if (!orderId || !amount) {
      return res
        .status(400)
        .json({ error: "orderId and amount required" });
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      return res.status(404).json({ error: "order_not_found" });
    }

    const requiredDeposits = calculateRequiredDeposits(
      order.priceTON,
      order.nPercent,
    );

    const params = getTransactionParams({
      type: "customer_deposit",
      orderId: parseInt(orderId),
      amount: requiredDeposits.customerDeposit,
    });

    res.json({
      params,
      required: requiredDeposits.customerDeposit,
    });
  } catch (e) {
    console.error("getCustomerDepositTransactionParams error:", e);
    res.status(500).json({ error: "internal_error" });
  }
};

/**
 * Получить параметры транзакции для депозита исполнителя
 */
export const getExecutorDepositTransactionParams: RequestHandler = async (
  req,
  res,
) => {
  try {
    const { orderId } = req.params;

    if (!orderId) {
      return res.status(400).json({ error: "orderId required" });
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      return res.status(404).json({ error: "order_not_found" });
    }

    const requiredDeposits = calculateRequiredDeposits(
      order.priceTON,
      order.nPercent,
    );

    const params = getTransactionParams({
      type: "executor_deposit",
      orderId: parseInt(orderId),
      amount: requiredDeposits.executorDeposit,
    });

    res.json({
      params,
      required: requiredDeposits.executorDeposit,
    });
  } catch (e) {
    console.error("getExecutorDepositTransactionParams error:", e);
    res.status(500).json({ error: "internal_error" });
  }
};

/**
 * Получить параметры транзакции для завершения заказа
 */
export const getCompleteOrderTransactionParams: RequestHandler = async (
  req,
  res,
) => {
  try {
    const { orderId } = req.params;

    if (!orderId) {
      return res.status(400).json({ error: "orderId required" });
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      return res.status(404).json({ error: "order_not_found" });
    }

    const params = getTransactionParams({
      type: "complete_order",
      orderId: parseInt(orderId),
    });

    res.json({ params });
  } catch (e) {
    console.error("getCompleteOrderTransactionParams error:", e);
    res.status(500).json({ error: "internal_error" });
  }
};

/**
 * Получить параметры транзакции для отмены заказа
 */
export const getCancelOrderTransactionParams: RequestHandler = async (
  req,
  res,
) => {
  try {
    const { orderId } = req.params;

    if (!orderId) {
      return res.status(400).json({ error: "orderId required" });
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      return res.status(404).json({ error: "order_not_found" });
    }

    const params = getTransactionParams({
      type: "cancel_order",
      orderId: parseInt(orderId),
    });

    res.json({ params });
  } catch (e) {
    console.error("getCancelOrderTransactionParams error:", e);
    res.status(500).json({ error: "internal_error" });
  }
};

/**
 * Получить информацию о требуемых депозитах для заказа
 */
export const getOrderDepositInfo: RequestHandler = async (req, res) => {
  try {
    const { orderId } = req.params;

    if (!orderId) {
      return res.status(400).json({ error: "orderId required" });
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      return res.status(404).json({ error: "order_not_found" });
    }

    const deposits = calculateRequiredDeposits(
      order.priceTON,
      order.nPercent,
    );

    res.json({
      orderId: order.id,
      priceTON: order.priceTON,
      serviceFeePct: order.nPercent,
      deposits,
    });
  } catch (e) {
    console.error("getOrderDepositInfo error:", e);
    res.status(500).json({ error: "internal_error" });
  }
};

/**
 * Обновить адрес контракта заказа (для отслеживания)
 */
export const updateOrderContractAddress: RequestHandler = async (
  req,
  res,
) => {
  try {
    const { orderId } = req.params;
    const { contractAddress } = req.body;

    if (!orderId || !contractAddress) {
      return res
        .status(400)
        .json({ error: "orderId and contractAddress required" });
    }

    if (!validateAddress(contractAddress)) {
      return res.status(400).json({ error: "invalid_address" });
    }

    const normalizedAddress = normalizeAddress(contractAddress);

    const order = await prisma.order.update({
      where: { id: orderId },
      data: { contractAddr: normalizedAddress },
    });

    res.json({ order });
  } catch (e) {
    console.error("updateOrderContractAddress error:", e);
    res.status(500).json({ error: "internal_error" });
  }
};

/**
 * Получить адрес контракта заказа
 */
export const getOrderContractAddress: RequestHandler = async (req, res) => {
  try {
    const { orderId } = req.params;

    if (!orderId) {
      return res.status(400).json({ error: "orderId required" });
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { contractAddr: true },
    });

    if (!order) {
      return res.status(404).json({ error: "order_not_found" });
    }

    res.json({ contractAddress: order.contractAddr });
  } catch (e) {
    console.error("getOrderContractAddress error:", e);
    res.status(500).json({ error: "internal_error" });
  }
};
