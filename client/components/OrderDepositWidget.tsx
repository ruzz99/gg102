import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useTonConnectUI, useTonWallet } from "@tonconnect/ui-react";
import { toNano } from "@ton/core";

export interface OrderDepositInfo {
  orderId: string;
  priceTON: number;
  serviceFeePct: number;
  deposits: {
    customerDeposit: number;
    executorDeposit: number;
    executorPayment: number;
    serviceFee: number;
    customerRefundOnCancel: number;
  };
  contractAddress?: string; // адрес OrderContract на блокчейне
}

interface OrderDepositWidgetProps {
  orderId: string;
  priceTON: number;
  serviceFeePct?: number;
  userRole: "customer" | "executor" | "viewer";
  orderStatus?: string;
  contractAddress?: string;
  onDepositRequired?: () => void;
  onDepositComplete?: () => void;
}

export function OrderDepositWidget({
  orderId,
  priceTON,
  serviceFeePct = 1,
  userRole,
  orderStatus = "created",
  contractAddress,
  onDepositRequired,
  onDepositComplete,
}: OrderDepositWidgetProps) {
  const [depositInfo, setDepositInfo] = useState<OrderDepositInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [sendingDeposit, setSendingDeposit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();
  const [tonConnectUI] = useTonConnectUI();
  const wallet = useTonWallet();

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        setError(null);

        // Load deposit info
        const response = await fetch(
          apiUrl(`/api/orders/${orderId}/deposit-info`),
        );
        if (!response.ok) {
          throw new Error("Failed to load deposit info");
        }
        const data = await response.json();
        setDepositInfo(data);
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Failed to load deposit info",
        );
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [orderId]);

  const sendCustomerDeposit = async () => {
    if (!wallet || !depositInfo) {
      toast({
        title: "Error",
        description: "Connect wallet first",
        variant: "destructive",
      });
      return;
    }

    if (!contractAddress) {
      toast({
        title: "Error",
        description: "Contract address not available",
        variant: "destructive",
      });
      return;
    }

    try {
      setSendingDeposit(true);
      setError(null);

      // Преобраз��вать TON в наноTON
      const amountNano = Math.floor(depositInfo.deposits.customerDeposit * 1e9);

      // Отправить транзакцию через TonConnect
      const transaction = {
        validUntil: Math.floor(Date.now() / 1000) + 600,
        messages: [
          {
            address: contractAddress,
            amount: amountNano.toString(),
            payload: "deposit from customer", // Сообщение для контракта
          },
        ],
      };

      const result = await tonConnectUI.sendTransaction(transaction as any);

      toast({
        title: "Success",
        description: `Deposit sent! Transaction: ${result}`,
      });

      if (onDepositRequired) {
        onDepositRequired();
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Failed to send deposit";
      setError(message);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setSendingDeposit(false);
    }
  };

  const sendExecutorDeposit = async () => {
    if (!wallet || !depositInfo) {
      toast({
        title: "Error",
        description: "Connect wallet first",
        variant: "destructive",
      });
      return;
    }

    if (!contractAddress) {
      toast({
        title: "Error",
        description: "Contract address not available",
        variant: "destructive",
      });
      return;
    }

    try {
      setSendingDeposit(true);
      setError(null);

      // Преобразовать TON в наноTON
      const amountNano = Math.floor(depositInfo.deposits.executorDeposit * 1e9);

      // Отправить транзакцию через TonConnect
      const transaction = {
        validUntil: Math.floor(Date.now() / 1000) + 600,
        messages: [
          {
            address: contractAddress,
            amount: amountNano.toString(),
            payload: "deposit from executor", // Сообщение для контракта
          },
        ],
      };

      const result = await tonConnectUI.sendTransaction(transaction as any);

      toast({
        title: "Success",
        description: `Executor deposit sent! Transaction: ${result}`,
      });

      if (onDepositRequired) {
        onDepositRequired();
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Failed to send deposit";
      setError(message);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setSendingDeposit(false);
    }
  };

  const completeOrder = async () => {
    if (!wallet || !contractAddress) {
      toast({
        title: "Error",
        description: "Connect wallet and ensure contract is deployed",
        variant: "destructive",
      });
      return;
    }

    try {
      setSendingDeposit(true);
      setError(null);

      // Отправить сообщение завершения (с минимальным газом)
      const transaction = {
        validUntil: Math.floor(Date.now() / 1000) + 600,
        messages: [
          {
            address: contractAddress,
            amount: toNano("0.1").toString(), // 0.1 TON для газа
            payload: "complete order", // Сообщение для контракта
          },
        ],
      };

      const result = await tonConnectUI.sendTransaction(transaction as any);

      toast({
        title: "Success",
        description: `Order completed! Transaction: ${result}`,
      });

      if (onDepositComplete) {
        onDepositComplete();
      }
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Failed to complete order";
      setError(message);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setSendingDeposit(false);
    }
  };

  const cancelOrder = async () => {
    if (!wallet || !contractAddress) {
      toast({
        title: "Error",
        description: "Connect wallet and ensure contract is deployed",
        variant: "destructive",
      });
      return;
    }

    try {
      setSendingDeposit(true);
      setError(null);

      // Отправить сообщение отмены
      const transaction = {
        validUntil: Math.floor(Date.now() / 1000) + 600,
        messages: [
          {
            address: contractAddress,
            amount: toNano("0.1").toString(), // 0.1 TON для газа
            payload: "cancel order", // Сообщение для контракта
          },
        ],
      };

      const result = await tonConnectUI.sendTransaction(transaction as any);

      toast({
        title: "Success",
        description: `Order cancelled! You'll receive a refund.`,
      });

      if (onDepositComplete) {
        onDepositComplete();
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Failed to cancel order";
      setError(message);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setSendingDeposit(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-lg border border-white/10 bg-white/5 p-4">
        <div className="text-sm text-white/70">Loading payment info...</div>
      </div>
    );
  }

  if (error && !depositInfo) {
    return (
      <div className="rounded-lg border border-red-600 bg-red-900/30 p-4">
        <div className="text-sm text-red-200">{error}</div>
      </div>
    );
  }

  if (!depositInfo) {
    return null;
  }

  if (!contractAddress) {
    return (
      <div className="rounded-lg border border-yellow-600 bg-yellow-900/30 p-4">
        <div className="text-sm text-yellow-200">
          ⚠️ Contract not deployed yet. Please wait...
        </div>
      </div>
    );
  }

  const { customerDeposit, executorDeposit, executorPayment, serviceFee } =
    depositInfo.deposits;

  return (
    <div className="space-y-4 rounded-lg border border-white/10 bg-white/5 p-4">
      <div className="text-sm font-semibold text-white">Order Payments</div>

      {/* Price Summary */}
      <div className="space-y-2 border-b border-white/10 pb-4">
        <div className="flex justify-between text-sm">
          <span className="text-white/60">Service Price:</span>
          <span className="text-white">{priceTON} TON</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-white/60">Service Fee:</span>
          <span className="text-white">
            {serviceFee.toFixed(3)} TON ({serviceFeePct}%)
          </span>
        </div>
      </div>

      {/* Customer Deposit */}
      {userRole === "customer" && (
        <div className="space-y-2 rounded-md border border-primary/20 bg-primary/10 p-3">
          <div className="text-sm font-medium text-primary">
            Your Deposit (Customer)
          </div>
          <div className="text-lg font-semibold text-white">
            {customerDeposit.toFixed(3)} TON
          </div>
          <p className="text-xs text-white/60">
            Service price + {serviceFeePct}% fee. You'll get{" "}
            {(priceTON - (priceTON * serviceFeePct) / 100).toFixed(3)} TON back
            if you cancel.
          </p>
          {orderStatus === "created" && (
            <Button
              className="w-full bg-primary text-primary-foreground"
              onClick={sendCustomerDeposit}
              disabled={sendingDeposit || !wallet}
            >
              {sendingDeposit ? "Sending..." : "Send Deposit"}
            </Button>
          )}
          {(orderStatus === "waiting_executor" ||
            orderStatus === "in_progress") && (
            <div className="text-xs text-green-400">
              ✓ Deposit sent ({customerDeposit.toFixed(3)} TON)
            </div>
          )}
          {orderStatus === "cancelled" && (
            <div className="text-xs text-blue-400">
              ↩ Order cancelled - refund processing
            </div>
          )}
        </div>
      )}

      {/* Executor Deposit */}
      {userRole === "executor" && (
        <div className="space-y-2 rounded-md border border-accent/20 bg-accent/10 p-3">
          <div className="text-sm font-medium text-accent">
            Your Deposit (Executor)
          </div>
          <div className="text-lg font-semibold text-white">
            {executorDeposit.toFixed(3)} TON
          </div>
          <p className="text-xs text-white/60">
            Refundable security deposit. You'll get {executorPayment.toFixed(3)}{" "}
            TON when work is done.
          </p>
          {orderStatus === "waiting_executor" && (
            <Button
              className="w-full bg-accent text-accent-foreground"
              onClick={sendExecutorDeposit}
              disabled={sendingDeposit || !wallet}
            >
              {sendingDeposit ? "Sending..." : "Send Deposit"}
            </Button>
          )}
          {(orderStatus === "in_progress" || orderStatus === "completed") && (
            <div className="text-xs text-green-400">
              ✓ Deposit sent ({executorDeposit.toFixed(3)} TON)
            </div>
          )}
        </div>
      )}

      {/* Complete Order (for customer) */}
      {userRole === "customer" && orderStatus === "in_progress" && (
        <div className="space-y-2 rounded-md border border-green-500/20 bg-green-500/10 p-3">
          <div className="text-sm font-medium text-green-400">
            Complete & Pay
          </div>
          <div className="text-sm text-white/70">
            When clicked, executor will receive {executorPayment.toFixed(3)} TON
            (includes their deposit refund)
          </div>
          <Button
            className="w-full bg-green-600 text-white hover:bg-green-700"
            onClick={completeOrder}
            disabled={sendingDeposit || !wallet}
          >
            {sendingDeposit ? "Processing..." : "Complete Order"}
          </Button>
        </div>
      )}

      {/* Cancel Order (for customer) */}
      {userRole === "customer" && orderStatus === "created" && (
        <div className="space-y-2 rounded-md border border-red-500/20 bg-red-500/10 p-3">
          <Button
            className="w-full bg-red-600 text-white hover:bg-red-700"
            onClick={cancelOrder}
            disabled={sendingDeposit || !wallet}
            variant="outline"
          >
            {sendingDeposit ? "Processing..." : "Cancel Order"}
          </Button>
          <p className="text-xs text-red-300">
            You'll receive {priceTON} TON back (fee keeps the project)
          </p>
        </div>
      )}

      {/* Viewer Info */}
      {userRole === "viewer" && (
        <div className="space-y-2 text-xs text-white/60">
          <div className="flex justify-between">
            <span>Customer Deposit:</span>
            <span>{customerDeposit.toFixed(3)} TON</span>
          </div>
          <div className="flex justify-between">
            <span>Executor Deposit:</span>
            <span>{executorDeposit.toFixed(3)} TON</span>
          </div>
          <div className="flex justify-between">
            <span>Executor Payment:</span>
            <span>{executorPayment.toFixed(3)} TON</span>
          </div>
          <div className="flex justify-between">
            <span>Service Fee:</span>
            <span>{serviceFee.toFixed(3)} TON</span>
          </div>
        </div>
      )}
    </div>
  );
}
