import { useState, useCallback } from "react";
import { apiUrl } from "@/lib/api";
import { useTonWallet } from "@tonconnect/ui-react";

export interface DepositInfo {
  orderId: string;
  priceTON: number;
  serviceFeePct: number;
  deposits: {
    customerDeposit: number;
    executorDeposit: number;
    executorPayment: number;
    serviceFee: number;
  };
}

export interface TransactionParams {
  to: string;
  value: string;
  payload?: string;
}

export function useOrderContracts() {
  const wallet = useTonWallet();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Получить параметр�� транзакции для депозита заказчика
   */
  const getCustomerDepositParams = useCallback(
    async (orderId: string) => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(
          apiUrl(`/api/orders/${orderId}/deposit-info`),
        );
        if (!response.ok) {
          throw new Error("Failed to get deposit info");
        }
        const data: DepositInfo = await response.json();
        return {
          orderId,
          amount: data.deposits.customerDeposit,
          info: data,
        };
      } catch (e) {
        const message =
          e instanceof Error ? e.message : "Failed to get deposit params";
        setError(message);
        throw e;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  /**
   * Получить параметры транзакции для депозита исполнителя
   */
  const getExecutorDepositParams = useCallback(async (orderId: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        apiUrl(`/api/orders/${orderId}/deposit-info`),
      );
      if (!response.ok) {
        throw new Error("Failed to get deposit info");
      }
      const data: DepositInfo = await response.json();
      return {
        orderId,
        amount: data.deposits.executorDeposit,
        info: data,
      };
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Failed to get deposit params";
      setError(message);
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Отправить депозит заказчика через TonConnect
   */
  const sendCustomerDeposit = useCallback(
    async (orderId: string, tonConnectUI: any) => {
      if (!wallet) {
        throw new Error("Wallet not connected");
      }

      try {
        setLoading(true);
        setError(null);

        // Получить информацию о депозите
        const depositInfo = await getCustomerDepositParams(orderId);

        // Преобразовать TON в наноTON
        const nanoTON = Math.floor(depositInfo.amount * 1e9).toString();

        // Отправить транзакцию
        const transaction = {
          validUntil: Math.floor(Date.now() / 1000) + 600,
          messages: [
            {
              address: "EQD-...mainContractAddress...", // нужно получить с сервера
              amount: nanoTON,
              payload: "", // TODO: доба��ить правильный payload
            },
          ],
        };

        const result = await tonConnectUI.sendTransaction(transaction);
        return result;
      } catch (e) {
        const message =
          e instanceof Error ? e.message : "Failed to send deposit";
        setError(message);
        throw e;
      } finally {
        setLoading(false);
      }
    },
    [wallet, getCustomerDepositParams],
  );

  /**
   * Отправить депозит исполнителя через TonConnect
   */
  const sendExecutorDeposit = useCallback(
    async (orderId: string, tonConnectUI: any) => {
      if (!wallet) {
        throw new Error("Wallet not connected");
      }

      try {
        setLoading(true);
        setError(null);

        // Получить информацию о депозите
        const depositInfo = await getExecutorDepositParams(orderId);

        // Преобразовать TON в наноTON
        const nanoTON = Math.floor(depositInfo.amount * 1e9).toString();

        // Отправить транзакцию
        const transaction = {
          validUntil: Math.floor(Date.now() / 1000) + 600,
          messages: [
            {
              address: "EQD-...mainContractAddress...", // нужно получи��ь с сервера
              amount: nanoTON,
              payload: "", // TODO: добавить правильный payload
            },
          ],
        };

        const result = await tonConnectUI.sendTransaction(transaction);
        return result;
      } catch (e) {
        const message =
          e instanceof Error ? e.message : "Failed to send deposit";
        setError(message);
        throw e;
      } finally {
        setLoading(false);
      }
    },
    [wallet, getExecutorDepositParams],
  );

  return {
    loading,
    error,
    getCustomerDepositParams,
    getExecutorDepositParams,
    sendCustomerDeposit,
    sendExecutorDeposit,
  };
}
