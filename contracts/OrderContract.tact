import "@stdlib/deploy";

contract OrderContract with Deployable {
    
    // Данные заказа
    id: Int;
    customer: Address;
    executor: Address?;
    amount: Int; // сумма заказа S в наноTON
    state: Int as uint8; // 0=created, 1=waiting_executor, 2=in_progress, 3=completed, 4=cancelled
    service_fee_percent: Int; // комиссия сервиса n%
    service_address: Address; // адрес для получения комиссии
    
    // Хранилище депозитов
    customer_deposit: Int = 0;
    executor_deposit: Int = 0;
    
    init(
        id: Int, 
        customer: Address, 
        amount: Int, 
        service_fee_percent: Int,
        service_address: Address
    ) {
        self.id = id;
        self.customer = customer;
        self.amount = amount;
        self.service_fee_percent = service_fee_percent;
        self.service_address = service_address;
        self.state = 0; // created
        self.customer_deposit = 0;
        self.executor_deposit = 0;
    }
    
    // Получение депозита от заказчика
    receive("deposit from customer") {
        require(sender() == self.customer, "Only customer can deposit");
        require(self.state == 0, "Order already has deposits");
        
        // Расчет необходимой суммы: S + (S * n / 100)
        let required_deposit: Int = self.amount + (self.amount * self.service_fee_percent / 100);
        require(context().value >= required_deposit, "Insufficient deposit");
        
        // Сохраняем депозит
        self.customer_deposit = required_deposit;
        
        // Если прислали больше - возвращаем излишек
        if (context().value > required_deposit) {
            let refund: Int = context().value - required_deposit;
            send(SendParameters{
                to: sender(),
                value: refund,
                mode: SendIgnoreErrors
            });
        }
        
        self.state = 1; // waiting_executor
    }
    
    // Получение депозита от исполнителя
    receive("deposit from executor") {
        require(self.state == 1, "Order not waiting for executor");
        require(sender() != self.customer, "Customer cannot be executor");
        
        // Расчет депозита исполнителя: S * 20 / 100
        let executor_deposit_required: Int = self.amount * 20 / 100;
        require(context().value >= executor_deposit_required, "Insufficient executor deposit");
        
        // Сохраняем исполнителя и депозит
        self.executor = sender();
        self.executor_deposit = executor_deposit_required;
        self.state = 2; // in_progress
        
        // Возвращаем излишек если есть
        if (context().value > executor_deposit_required) {
            let refund: Int = context().value - executor_deposit_required;
            send(SendParameters{
                to: sender(),
                value: refund,
                mode: SendIgnoreErrors
            });
        }
    }
    
    // Завершение заказа и распределение средств
    receive("complete order") {
        require(self.state == 2, "Order not in progress");
        require(sender() == self.customer, "Only customer can complete order");
        require(self.executor != null, "No executor assigned");
        
        let executor_address: Address = self.executor!!;
        
        // Расчет выплат:
        // 1. Исполни��елю: S * 120/100 (включает его 20% депозит)
        let executor_payment: Int = self.amount * 120 / 100;
        
        // 2. Проекту: S * n/100 (комиссия, минус газ)
        let service_fee: Int = self.amount * self.service_fee_percent / 100;
        
        // Оставляем ~0.05 TON для газа транзакций
        let gas_reserve: Int = ton("0.05");
        
        // Проверяем баланс контракта
        let contract_balance: Int = myBalance();
        let total_required: Int = executor_payment + service_fee + gas_reserve;
        require(contract_balance >= total_required, "Insufficient contract balance");
        
        // Выплата исполнителю (включает возврат его депозита 20%)
        send(SendParameters{
            to: executor_address,
            value: executor_payment,
            mode: SendIgnoreErrors
        });
        
        // Выплата сервису (комиссия)
        let service_payment: Int = service_fee;
        send(SendParameters{
            to: self.service_address,
            value: service_payment,
            mode: SendIgnoreErrors
        });
        
        // Отправляем остаток себе (должно быть близко к 0, или маленький остаток на газ)
        let remaining: Int = myBalance() - gas_reserve;
        if (remaining > ton("0.01")) {
            send(SendParameters{
                to: self.service_address,
                value: remaining,
                mode: SendIgnoreErrors
            });
        }
        
        self.state = 3; // completed
    }
    
    // Отмена заказа (возврат средств заказчику)
    receive("cancel order") {
        require(sender() == self.customer, "Only customer can cancel");
        require(self.state == 1, "Cannot cancel in current state");
        
        // Возвращаем только цену (S), БЕЗ комиссии
        let refund: Int = self.amount;
        send(SendParameters{
            to: self.customer,
            value: refund,
            mode: SendIgnoreErrors
        });
        
        // Комиссия (S * n/100) остается на контракте и отправляется сервису
        let service_fee: Int = self.amount * self.service_fee_percent / 100;
        let remaining: Int = myBalance() - ton("0.01");
        if (remaining > 0) {
            send(SendParameters{
                to: self.service_address,
                value: remaining,
                mode: SendIgnoreErrors
            });
        }
        
        self.state = 4; // cancelled
    }
    
    // Геттеры
    get fun get_order_info(): (Int, Address, Int, Int) {
        return (self.id, self.customer, self.amount, self.state);
    }
    
    get fun get_calculated_deposits(): (Int, Int) {
        let customer_deposit_required: Int = self.amount + (self.amount * self.service_fee_percent / 100);
        let executor_deposit_required: Int = self.amount * 20 / 100;
        return (customer_deposit_required, executor_deposit_required);
    }
    
    get fun get_executor(): Address? {
        return self.executor;
    }
    
    get fun get_balances(): (Int, Int) {
        return (self.customer_deposit, self.executor_deposit);
    }
    
    get fun get_state(): Int {
        return self.state;
    }
}
