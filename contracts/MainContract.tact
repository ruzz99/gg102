import "@stdlib/deploy";

// Структура для хранения информации о заказе
struct OrderInfo {
    id: Int;
    customer: Address;
    executor: Address?;
    amount: Int;
    state: Int as uint8; // 0=created, 1=waiting_executor, 2=in_progress, 3=completed, 4=cancelled
    service_fee_percent: Int;
    order_contract_address: Address?;
    created_at: Int;
}

contract MainContract with Deployable {
    
    // Переменные контракта
    service_fee_percent: Int;
    owner: Address;
    service_address: Address; // адрес для получения комиссии
    orders: map<Int, OrderInfo>;
    order_counter: Int;
    
    init(initial_fee_percent: Int, service_address_: Address) {
        self.service_fee_percent = initial_fee_percent;
        self.owner = sender();
        self.service_address = service_address_;
        self.order_counter = 0;
    }
    
    // Создание нового заказа
    receive("create order") {
        let customer_address: Address = sender();
        let amount: Int = context().value;
        require(amount > 0, "Amount must be positive");
        
        // Создаем ID заказа
        let order_id: Int = self.order_counter;
        self.order_counter = self.order_counter + 1;
        
        // Сохраняем информацию о заказе
        let order_info: OrderInfo = OrderInfo{
            id: order_id,
            customer: customer_address,
            executor: null,
            amount: amount,
            state: 0, // created
            service_fee_percent: self.service_fee_percent,
            order_contract_address: null,
            created_at: now()
        };
        
        self.orders.set(order_id, order_info);
    }
    
    // Обновить информацию о заказе (добавить адрес контракта)
    receive("update order") {
        // Only callable by owner for now
        require(sender() == self.owner, "Only owner can update");
    }
    
    // Получить информацию о заказе
    get fun get_order(order_id: Int): OrderInfo? {
        return self.orders.get(order_id);
    }
    
    // Получить количество заказов
    get fun get_order_count(): Int {
        return self.order_counter;
    }
    
    // Получить адрес сервиса
    get fun get_service_address(): Address {
        return self.service_address;
    }
    
    // Получить процент комиссии
    get fun get_fee_percent(): Int {
        return self.service_fee_percent;
    }
}
