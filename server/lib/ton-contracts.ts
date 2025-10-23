import { Address, toNano, beginCell } from "@ton/core";

/**
 * TON Contract SDK для взаимодействия с заказами
 * Предполагает, что MainContract уже развернут
 */

export interface OrderState {
  id: number;
  customer: string;
  executor: string | null;
  amount: bigint;
  state: number;
  service_fee_percent: number;
  customer_deposit: bigint;
  executor_deposit: bigint;
}

export interface ContractConfig {
  mainContractAddress: string; // адрес развернутого MainContract
  serviceAddress: string; // адрес для получения комиссии
  tonApiKey?: string;
}

let contractConfig: ContractConfig | null = null;

export function initTonContractConfig(config: ContractConfig) {
  contractConfig = config;
  console.log(
    "[TON Contracts] Initialized with MainContract:",
    config.mainContractAddress,
    "Service Address:",
    config.serviceAddress,
  );
}

export function getContractConfig(): ContractConfig {
  if (!contractConfig) {
    throw new Error(
      "TON Contract config not initialized. Call initTonContractConfig first.",
    );
  }
  return contractConfig;
}

/**
 * Возвращает адрес MainContract
 */
export function getMainContractAddress(): Address {
  const config = getContractConfig();
  return Address.parse(config.mainContractAddress);
}

/**
 * Создает ячейку с сообщением для создания заказа
 * Формат: CreateOrderMsg { customer: Address, amount: Int }
 */
export function createOrderMessage(
  customerAddress: string,
  amountTON: number,
): Cell {
  const cell = beginCell()
    .storeAddress(Address.parse(customerAddress))
    .storeCoins(toNano(amountTON))
    .endCell();
  return cell;
}

/**
 * Создает ячейку с сообщением о депозите от заказчика
 * Формат: DepositFromCustomerMsg { order_id: Int }
 */
export function createCustomerDepositMessage(orderId: number): Cell {
  const cell = beginCell().storeInt(orderId, 32).endCell();
  return cell;
}

/**
 * Создает ячейку с сообщением о депозите от исполнителя
 * Формат: DepositFromExecutorMsg { order_id: Int }
 */
export function createExecutorDepositMessage(orderId: number): Cell {
  const cell = beginCell().storeInt(orderId, 32).endCell();
  return cell;
}

/**
 * Создает ячейку с сообщением о завершении заказа
 * Формат: CompleteOrderMsg { order_id: Int }
 */
export function createCompleteOrderMessage(orderId: number): Cell {
  const cell = beginCell().storeInt(orderId, 32).endCell();
  return cell;
}

/**
 * Создает ячейку с сообщением об отмене заказа
 * Формат: CancelOrderMsg { order_id: Int }
 */
export function createCancelOrderMessage(orderId: number): Cell {
  const cell = beginCell().storeInt(orderId, 32).endCell();
  return cell;
}

/**
 * Информация о требуемых депозитах и платежах для заказа
 */
export function calculateRequiredDeposits(
  amountTON: number,
  serviceFeePct: number,
): {
  customerDeposit: number;
  executorDeposit: number;
  executorPayment: number;
  serviceFee: number;
  customerRefundOnCancel: number; // при отмене - только S, без комиссии
} {
  const amountNano = toNano(amountTON);

  // Депозит заказчика: S + (S * n / 100)
  const customerDepositNano =
    amountNano + (amountNano * BigInt(serviceFeePct)) / BigInt(100);

  // Депозит исполнителя: S * 20 / 100
  const executorDepositNano = (amountNano * BigInt(20)) / BigInt(100);

  // Платеж исполнителю: S * 120 / 100 (включает возврат его 20% депозита)
  const executorPaymentNano = (amountNano * BigInt(120)) / BigInt(100);

  // Комиссия сервиса: S * n / 100
  const serviceFeeNano = (amountNano * BigInt(serviceFeePct)) / BigInt(100);

  // При отмене - возврат только S
  const customerRefundNano = amountNano;

  return {
    customerDeposit: Number(customerDepositNano) / 1e9,
    executorDeposit: Number(executorDepositNano) / 1e9,
    executorPayment: Number(executorPaymentNano) / 1e9,
    serviceFee: Number(serviceFeeNano) / 1e9,
    customerRefundOnCancel: Number(customerRefundNano) / 1e9,
  };
}

/**
 * Валидирует адрес TON кошелька
 */
export function validateAddress(address: string): boolean {
  try {
    Address.parse(address);
    return true;
  } catch {
    return false;
  }
}

/**
 * Конвертирует адрес в standardized format
 */
export function normalizeAddress(address: string): string {
  try {
    return Address.parse(address).toString();
  } catch {
    return address;
  }
}

// Типы для операций
export type TransactionType =
  | "create_order"
  | "customer_deposit"
  | "executor_deposit"
  | "complete_order"
  | "cancel_order";

/**
 * Параметры для отправки транзакции (используется на клиенте)
 */
export interface TransactionParams {
  type: TransactionType;
  orderId?: number;
  amount?: number; // в TON
  customerAddress?: string;
}

/**
 * Получает параметры для отправки транзакции в TonConnect
 */
export function getTransactionParams(params: TransactionParams): {
  to: string;
  value: string;
  payload?: string;
} {
  const mainContractAddress = getMainContractAddress().toString();

  switch (params.type) {
    case "create_order": {
      if (!params.customerAddress || params.amount === undefined) {
        throw new Error("customerAddress and amount required for create_order");
      }
      const amount = toNano(params.amount).toString();
      return {
        to: mainContractAddress,
        value: amount,
      };
    }

    case "customer_deposit": {
      if (params.orderId === undefined || params.amount === undefined) {
        throw new Error("orderId and amount required for customer_deposit");
      }
      const amount = toNano(params.amount).toString();
      return {
        to: mainContractAddress,
        value: amount,
      };
    }

    case "executor_deposit": {
      if (params.orderId === undefined || params.amount === undefined) {
        throw new Error("orderId and amount required for executor_deposit");
      }
      const amount = toNano(params.amount).toString();
      return {
        to: mainContractAddress,
        value: amount,
      };
    }

    case "complete_order": {
      if (params.orderId === undefined) {
        throw new Error("orderId required for complete_order");
      }
      return {
        to: mainContractAddress,
        value: toNano(0.1).toString(), // 0.1 TON для газа
      };
    }

    case "cancel_order": {
      if (params.orderId === undefined) {
        throw new Error("orderId required for cancel_order");
      }
      return {
        to: mainContractAddress,
        value: toNano(0.1).toString(), // 0.1 TON для газа
      };
    }

    default:
      throw new Error(`Unknown transaction type: ${params.type}`);
  }
}

export type Cell = ReturnType<typeof beginCell>;
