# TON Smart Contracts Integration

Этот документ описывает интеграцию TON smart contracts для управления заказами и платежами в приложении FreeLTON.

## Архитектура

### Контракты

1. **MainContract** - Главный контракт (реестр заказов)
   - Хранит информацию о всех заказах
   - Выступает как фабрика для создания заказов
   - Отслеживает состояния заказов
   - Минимальная логика, почти все в OrderContract

2. **OrderContract** - Контракт для КАЖДОГО заказа
   - Развертывается при создании нового заказа
   - Хранит депозиты заказчика и исполнителя
   - Управляет платежами и возвратами
   - Отправляет комиссию на адрес проекта (`UQBcLz6eVP6SXz2y2pR1iOPGfbzufOFgwmroTMbQlD9svfSi`)
   - **Ключевая логика:**
     - При завершении: исполнителю `S*120%`, проекту `~S*n%`, остаток `≈0`
     - При отмене: заказчику возвращается `S` (только цена, без комиссии)

### Файлы контрактов

- `contracts/MainContract.tact` - Главный контракт на Tact
- `contracts/OrderContract.tact` - Контракт заказа на Tact

## Развертывание контрактов

### Требования

1. Установить Tact компилятор:
```bash
npm install -g @tact-lang/tact
```

2. Установить ton-cli:
```bash
npm install -g @ton/cli
```

### Шаги развертывания

1. **Скомпилировать контракты**:
```bash
cd contracts
tact MainContract.tact
tact OrderContract.tact
cd ..
```

Это создаст скомпилированные файлы в `contracts/` директории.

2. **Развернуть MainContract на testnet**:
```bash
ton contract deploy MainContract.ts 5
```

3. **Сохранить адрес контракта**:

После развертывания MainContract, скопируйте адрес контракта и добавьте его в переменные окружения:

```bash
MAIN_CONTRACT_ADDRESS="EQD..." # адрес из развертывания
```

## Интеграция в приложение

### Переменные окружения

Добавить в `.env`:

```env
TON_MAIN_CONTRACT_ADDRESS=EQD...    # адрес развернутого MainContract на блокчейне
TON_SERVICE_ADDRESS=UQBcLz6eVP6SXz2y2pR1iOPGfbzufOFgwmroTMbQlD9svfSi  # адрес для получения комиссии
```

### Настройка сервера

Сервер автоматически инициализирует конфиг из переменных окружения в `server/index.ts`.

2. API endpoints для работы с контрактами:

- `POST /api/orders/contracts/create-params` - Получить параметры транзакции для создания заказа
- `GET /api/orders/:orderId/deposit-info` - Получить информацию о требуемых депозитах
- `POST /api/orders/:orderId/customer-deposit-params` - Получить параметры для депозита заказчика
- `POST /api/orders/:orderId/executor-deposit-params` - Получить параметры для депозита исполнителя
- `POST /api/orders/:orderId/complete-params` - Получить параметры для завершения заказа
- `POST /api/orders/:orderId/cancel-params` - Получить параметры для отмены заказа
- `PUT /api/orders/:orderId/contract-address` - Обновить адрес контракта заказа

### Использование на клиенте

1. **Хук useOrderContracts**:

```typescript
import { useOrderContracts } from "@/hooks/useOrderContracts";

function MyComponent() {
  const { getCustomerDepositParams, sendCustomerDeposit } = useOrderContracts();
  
  // Получить информацию о депозите
  const depositInfo = await getCustomerDepositParams(orderId);
  
  // Отправить депозит
  await sendCustomerDeposit(orderId, tonConnectUI);
}
```

2. **Компонент OrderDepositWidget**:

```typescript
import { OrderDepositWidget } from "@/components/OrderDepositWidget";

<OrderDepositWidget
  orderId={order.id}
  priceTON={order.priceTON}
  serviceFeePct={order.nPercent}
  userRole="customer" // или "executor"
  orderStatus={order.status}
  onDepositRequired={() => {
    // Обработать нажатие кнопки депозита
  }}
  onDepositComplete={() => {
    // Обработать завершение заказа
  }}
/>
```

## Потоки операций

### Создание заказа

1. **Заказчик создает заказ** через UI (CreateOffer page)
2. **Сервер сохраняет заказ** в БД (`POST /api/orders`)
3. **Развернуть OrderContract** (вне приложения - требует специального инструмента или скрипта)
4. **Сохранить адрес контракта** в БД через `PUT /api/orders/:orderId/contract-address`
5. **Заказчик отправляет депозит** через TonConnect:
   - Адрес: `OrderContract`
   - Сумма: `S + (S * n/100)`
   - Сообщение: `"deposit from customer"`

### Принятие заказа исполнителем

1. **Исполнитель находит заказ** через Take page
2. **Переходит в чат** с заказчиком
3. **Отправляет депозит** через TonConnect:
   - Адрес: `OrderContract`
   - Сумма: `S * 20/100`
   - Сообщение: `"deposit from executor"`
4. **Статус заказа** изменяется на "in_progress"

### Завершение заказа

1. **Заказчик видит** кнопку "Complete & Pay" в чате
2. **Отправляет сообщение** в OrderContract:
   - Адрес: `OrderContract`
   - Сумма: `0.1 TON` (для газа)
   - Сообщение: `"complete order"`
3. **OrderContract отправляет**:
   - Исполнителю: `S * 120/100` (зарплата + возврат его депозита)
   - Проекту: ~`S * n/100` (комиссия)
   - Остаток: ≈0

### Отмена заказа

1. **Заказчик может отменить** если исполнитель еще не принял (статус = "created")
2. **Отправляет сообщение**:
   - Адрес: `OrderContract`
   - Сумма: `0.1 TON` (для газа)
   - Сообщение: `"cancel order"`
3. **OrderContract отправляет**:
   - Заказчику: `S` (только цена, БЕЗ комиссии)
   - Проекту: комиссия (остаток от депозита)

## Расчеты

Где `S` = цена заказа, `n` = процент комиссии сервиса

- **Депозит заказчика**: `S + (S * n / 100)`
- **Депозит исполнителя**: `S * 20 / 100` (рефундируемый)
- **Платеж исполнителю**: `S * 120 / 100` (цена + 20% за работу)
- **Комиссия сервиса**: `S * n / 100`

## Переменные окружения

```env
MAIN_CONTRACT_ADDRESS=EQD... # адрес развернутого MainContract
```

## Дополнительные заметки

1. Контракты используют сообщения (messages) вместо вызовов функций
2. Все суммы в наноTON (1 TON = 1e9 наноTON)
3. Требуется 0.1+ TON на контракте для обработки пересылок
4. Тестирование на testnet перед развертыванием на mainnet

## Тестирование

1. Развернуть контракты на testnet
2. Получить testnet TON из faucet
3. Протестировать потоки через UI приложения
4. Проверить транзакции через TonScan

## Развертывание на mainnet

⚠️ Перед развертыванием на mainnet:

1. Проверить контракты на безопасность
2. Протестировать все сценарии на testnet
3. Убедиться что комиссии и расчеты правильные
4. Иметь резервные коды для восстановления
