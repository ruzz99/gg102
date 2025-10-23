import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useTonConnectUI } from "@tonconnect/ui-react";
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
  };
}

interface OrderDepositWidgetProps {
  orderId: string;
  priceTON: number;
  serviceFeePct?: number;
  userRole: "customer" | "executor" | "viewer";
  orderStatus?: string;
  onDepositRequired?: () => void;
  onDepositComplete?: () => void;
}

export function OrderDepositWidget({
  orderId,
  priceTON,
  serviceFeePct = 1,
  userRole,
  orderStatus = "created",
  onDepositRequired,
  onDepositComplete,
}: OrderDepositWidgetProps) {
  const [depositInfo, setDepositInfo] = useState<OrderDepositInfo | null>(null);
  const [mainContractAddress, setMainContractAddress] = useState<string | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [sendingDeposit, setSendingDeposit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();
  const [tonConnectUI] = useTonConnectUI();

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        setError(null);

        // Load contract config
        const configRes = await fetch(
          apiUrl("/api/orders/contracts/config"),
        );
        if (configRes.ok) {
          const configData = await configRes.json();
          setMainContractAddress(configData.mainContractAddress);
        }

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

  if (loading) {
    return (
      <div className="rounded-lg border border-white/10 bg-white/5 p-4">
        <div className="text-sm text-white/70">Loading deposit information...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-600 bg-red-900/30 p-4">
        <div className="text-sm text-red-200">{error}</div>
      </div>
    );
  }

  if (!depositInfo) {
    return null;
  }

  const { customerDeposit, executorDeposit } = depositInfo.deposits;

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
          <span className="text-white">{depositInfo.deposits.serviceFee.toFixed(3)} TON ({serviceFeePct}%)</span>
        </div>
      </div>

      {/* Customer Deposit */}
      {userRole === "customer" && (
        <div className="space-y-2 rounded-md border border-primary/20 bg-primary/10 p-3">
          <div className="text-sm font-medium text-primary">Your Deposit (Customer)</div>
          <div className="text-lg font-semibold text-white">
            {customerDeposit.toFixed(3)} TON
          </div>
          <p className="text-xs text-white/60">
            This includes the service price + {serviceFeePct}% fee
          </p>
          {orderStatus === "created" && (
            <Button
              className="w-full bg-primary text-primary-foreground"
              onClick={onDepositRequired}
              disabled={loading}
            >
              Send Deposit
            </Button>
          )}
          {orderStatus !== "created" && (
            <div className="text-xs text-green-400">✓ Deposit sent</div>
          )}
        </div>
      )}

      {/* Executor Deposit */}
      {userRole === "executor" && (
        <div className="space-y-2 rounded-md border border-accent/20 bg-accent/10 p-3">
          <div className="text-sm font-medium text-accent">Your Deposit (Executor)</div>
          <div className="text-lg font-semibold text-white">
            {executorDeposit.toFixed(3)} TON
          </div>
          <p className="text-xs text-white/60">
            Refundable security deposit (20% of service price)
          </p>
          {orderStatus === "waiting_executor" && (
            <Button
              className="w-full bg-accent text-accent-foreground"
              onClick={onDepositRequired}
              disabled={loading}
            >
              Send Deposit
            </Button>
          )}
          {orderStatus !== "waiting_executor" && (
            <div className="text-xs text-green-400">✓ Deposit sent</div>
          )}
        </div>
      )}

      {/* Executor Payment (for customer to see) */}
      {userRole === "customer" && orderStatus === "in_progress" && (
        <div className="space-y-2 rounded-md border border-green-500/20 bg-green-500/10 p-3">
          <div className="text-sm font-medium text-green-400">Executor Payment</div>
          <div className="text-lg font-semibold text-white">
            {depositInfo.deposits.executorPayment.toFixed(3)} TON
          </div>
          <p className="text-xs text-white/60">
            What the executor will receive when work is completed
          </p>
          <Button
            className="w-full bg-green-600 text-white hover:bg-green-700"
            onClick={onDepositComplete}
            disabled={loading}
          >
            Complete & Pay
          </Button>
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
            <span>{depositInfo.deposits.executorPayment.toFixed(3)} TON</span>
          </div>
        </div>
      )}
    </div>
  );
}
