import "@stdlib/deploy";

// Структура для хранения информации о заказе
struct OrderData {
    id: Int;
    customer: Address;
    executor: Address?;
    amount: Int; // сумма заказа S в наноTON
    state: Int as uint8; // 0=created, 1=waiting_executor, 2=in_progress, 3=completed, 4=cancelled
    service_fee_percent: Int;
    customer_deposit: Int; // фактический депозит
    executor_deposit: Int; // фактический депозит
    created_at: Int;
}

message CreateOrderMsg {
    customer: Address;
    amount: Int;
}

message DepositFromCustomerMsg {
    order_id: Int;
}

message DepositFromExecutorMsg {
    order_id: Int;
}

message CompleteOrderMsg {
    order_id: Int;
}

message CancelOrderMsg {
    order_id: Int;
}

contract MainContract with Deployable {
    
    // Переменные контракта
    service_fee_percent: Int;
    owner: Address;
    orders: map<Int, OrderData>;
    order_counter: Int;
    
    init(initial_fee_percent: Int) {
        self.service_fee_percent = initial_fee_percent;
        self.owner = sender();
        self.order_counter = 0;
    }
    
    // Функция создания нового заказа
    receive(msg: CreateOrderMsg) {
        let customer_address: Address = msg.customer;
        
        // Создаем ID заказа
        let order_id: Int = self.order_counter;
        self.order_counter = self.order_counter + 1;
        
        // Сохраняем информацию о заказе
        let order_data: OrderData = OrderData{
            id: order_id,
            customer: customer_address,
            executor: null,
            amount: msg.amount,
            state: 0, // created
            service_fee_percent: self.service_fee_percent,
            customer_deposit: 0,
            executor_deposit: 0,
            created_at: now()
        };
        
        self.orders.set(order_id, order_data);
    }
    
    // Получение депозита от заказчика
    receive(msg: DepositFromCustomerMsg) {
        let order_opt: OrderData? = self.orders.get(msg.order_id);
        require(order_opt != null, "Order not found");
        
        let order: OrderData = order_opt!!;
        
        require(sender() == order.customer, "Only customer can deposit");
        require(order.state == 0, "Order already has deposits");
        
        // Расчет необходимой суммы: S + (S * n / 100)
        let required_deposit: Int = order.amount + (order.amount * order.service_fee_percent / 100);
        require(context().value >= required_deposit, "Insufficient deposit");
        
        // Обновляем депозит
        order.customer_deposit = required_deposit;
        order.state = 1; // waiting_executor
        
        self.orders.set(msg.order_id, order);
        
        // Если прислали больше - возвр��щаем излишек
        if (context().value > required_deposit) {
            let refund: Int = context().value - required_deposit;
            send(SendParameters{
                to: sender(),
                value: refund,
                mode: SendIgnoreErrors
            });
        }
    }
    
    // Получение депозита от исполнителя
    receive(msg: DepositFromExecutorMsg) {
        let order_opt: OrderData? = self.orders.get(msg.order_id);
        require(order_opt != null, "Order not found");
        
        let order: OrderData = order_opt!!;
        
        require(order.state == 1, "Order not waiting for executor");
        require(sender() != order.customer, "Customer cannot be executor");
        
        // Расчет депозита исполнителя: S * 20 / 100
        let executor_deposit_required: Int = order.amount * 20 / 100;
        require(context().value >= executor_deposit_required, "Insufficient executor deposit");
        
        // Сохраняем исполнителя и обновляем состояние
        order.executor = sender();
        order.executor_deposit = executor_deposit_required;
        order.state = 2; // in_progress
        
        self.orders.set(msg.order_id, order);
        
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
    receive(msg: CompleteOrderMsg) {
        let order_opt: OrderData? = self.orders.get(msg.order_id);
        require(order_opt != null, "Order not found");
        
        let order: OrderData = order_opt!!;
        
        require(order.state == 2, "Order not in progress");
        require(sender() == order.customer, "Only customer can complete order");
        require(order.executor != null, "No executor assigned");
        
        let executor_address: Address = order.executor!!;
        
        // Расчет выплат
        let executor_payment: Int = order.amount * 120 / 100; // 120% от S
        let service_fee: Int = order.amount * order.service_fee_percent / 100; // n% от S
        
        // Проверяем что на контракте достаточно средств
        let contract_balance: Int = myBalance();
        let total_required: Int = executor_payment + service_fee;
        require(contract_balance >= total_required, "Insufficient contract balance");
        
        // Выплата исполнителю
        send(SendParameters{
            to: executor_address,
            value: executor_payment,
            mode: SendIgnoreErrors
        });
        
        // Комиссия остается на контракте (может быть выведена владельцем позже)
        // или отправлена на специальный адрес комиссии
        
        order.state = 3; // completed
        self.orders.set(msg.order_id, order);
    }
    
    // Отмена заказа (возврат средств заказчику)
    receive(msg: CancelOrderMsg) {
        let order_opt: OrderData? = self.orders.get(msg.order_id);
        require(order_opt != null, "Order not found");
        
        let order: OrderData = order_opt!!;
        
        require(sender() == order.customer, "Only customer can cancel");
        require(order.state == 1, "Cannot cancel in current state");
        
        // Возвращаем депозит заказчику
        let refund: Int = order.customer_deposit;
        send(SendParameters{
            to: order.customer,
            value: refund,
            mode: SendIgnoreErrors
        });
        
        order.state = 4; // cancelled
        self.orders.set(msg.order_id, order);
    }
    
    // Функция изменения комиссии сервиса (только для владельца)
    receive("update fee") {
        require(sender() == self.owner, "Only owner can update fee");
        self.service_fee_percent = 5; // пример значения, лучше принимать как параметр через struct
    }
    
    // Вывод комиссии владельцем
    receive("withdraw commission") {
        require(sender() == self.owner, "Only owner can withdraw");
        let balance: Int = myBalance();
        let amount_to_send: Int = balance - ton("0.1"); // оставляем 0.1 TON для газа
        send(SendParameters{
            to: sender(),
            value: amount_to_send,
            mode: SendIgnoreErrors
        });
    }
    
    // Геттер для получения информации о заказе
    get fun get_order(order_id: Int): OrderData? {
        return self.orders.get(order_id);
    }
    
    // Геттер для получения количества заказов
    get fun get_order_count(): Int {
        return self.order_counter;
    }
    
    // Геттер для получения комиссии
    get fun get_fee_percent(): Int {
        return self.service_fee_percent;
    }
}
