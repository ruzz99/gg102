# TON Smart Contracts Integration - Testing Guide

Руководство по тестированию интеграции TON смарт контрактов в приложении FreeLTON.

## Быстрый старт

### 1. Подготовка окружения

```bash
# Установить зависимости
npm install

# Создать .env файл с контрактами
cat > .env << EOF
TON_MAIN_CONTRACT_ADDRESS=EQD...mainContractAddress...
TON_SERVICE_ADDRESS=UQBcLz6eVP6SXz2y2pR1iOPGfbzufOFgwmroTMbQlD9svfSi
EOF

# Запустить dev сервер
npm run dev
```

### 2. Подключить TON кошелек

1. Откройте приложение в браузере
2. Нажмите "Connect Wallet" в верхней части
3. Выберите TON кошелек (Tonkeeper, TonHub, etc)
4. Подтвердите подключение

### 3. Протестировать полный цикл заказа

## Тестовый сценарий

### Сценарий 1: Создание и завершение заказа (успешный случай)

**Шаг 1: Создать заказ (от заказчика)**

1. Перейти на страницу "Make" → "Create a New Offer"
2. Заполнить форму:
   - Title: "Test Task"
   - Budget: 10 (TON)
   - Description: "Test description"
3. Нажать "Create Offer"
4. ✅ Заказ создан в БД

**Шаг 2: Найти заказ (от исполнителя)**

1. Открыть другой браузер/аккаунт (или другой кошелек)
2. Перейти на "Take"
3. Найти заказ "Test Task"
4. Нажать "I'm ready" → "Chat"

**Шаг 3: Заказчик отправляет депозит**

1. Вернуться в чат заказчика
2. Увидеть виджет OrderDepositWidget
3. Нажать "Send Deposit" (если контракт разв��рнут)
4. Подтвердить транзакцию в кошельке
5. ✅ Депозит отправлен на OrderContract

**Шаг 4: Исполнитель отправляет депозит**

1. В чате исполнителя нажать "Send Deposit" (executor deposit)
2. Подтвердить транзакцию
3. ✅ Заказ переходит в "in_progress"

**Шаг 5: Заказчик завершает заказ**

1. Вернуться в чат заказчика
2. Нажать "Complete & Pay"
3. Подтвердить финальную транзакцию
4. ✅ Блокчейн распределяет средства:
   - Исполнителю: 10 \* 120% = 12 TON
   - Проекту: ~0.1 TON (комиссия)

### Сценарий 2: Отмена заказа (до принятия)

**Шаг 1: Создать заказ**

- (см. выше Шаг 1)

**Шаг 2: Отправить депозит заказчика**

- (см. выше Шаг 3)

**Шаг 3: Отменить заказ (до исполнителя)**

1. В чате заказчика нажать "Cancel Order"
2. Подтвердить транзакцию
3. ✅ Возврат: 10 TON заказчику, 0.1 TON проекту

## API Endpoints для тестирования

### Получить конфиг контракта

```bash
curl http://localhost:3000/api/orders/contracts/config
```

**Ответ:**

```json
{
  "mainContractAddress": "EQD..."
}
```

### Получить информацию о депозитах заказа

```bash
curl http://localhost:3000/api/orders/{orderId}/deposit-info
```

**Ответ:**

```json
{
  "orderId": "123",
  "priceTON": 10,
  "serviceFeePct": 1,
  "deposits": {
    "customerDeposit": 10.1,
    "executorDeposit": 2,
    "executorPayment": 12,
    "serviceFee": 0.1,
    "customerRefundOnCancel": 10
  }
}
```

### Получить адрес контракта заказа

```bash
curl http://localhost:3000/api/orders/{orderId}/contract-address
```

### Обновить адрес контракта

```bash
curl -X PUT http://localhost:3000/api/orders/{orderId}/contract-address \
  -H "Content-Type: application/json" \
  -d '{"contractAddress": "EQD..."}'
```

## Тестирование на Testnet

### 1. Получить тестовые TON

1. Перейти на https://testnet-faucet.ton.org/
2. Вставить адрес кошелька
3. Получить 5 TON

### 2. Развернуть контракты на testnet

```bash
# Следовать инструкциям в DEPLOY_CONTRACTS.md
npm run deploy:testnet
```

### 3. Обновить переменные окружения

```env
TON_MAIN_CONTRACT_ADDRESS=EQD...testnet...
```

### 4. Запустить тесты

```bash
npm test
```

## Проверка логов

### Сервер логи

```bash
# Смотрить логи в консоли
npm run dev

# Ищите эти сообщения:
# [TON Contracts] Initialized with MainContract:
# [Server] TON Contracts initialized
```

### Клиентские логи

1. Откройте DevTools (F12)
2. Перейдите на вкладку "Console"
3. Создайте заказ и ищите логи

### Блокчейн транзакции

1. Откройте https://testnet.tonscan.org/
2. Найдите адрес вашего кошелька
3. Проверьте все транзакции

## Ошибки и решение проблем

### ❌ "Contract config not initialized"

**Причина:** `TON_MAIN_CONTRACT_ADDRESS` не установлена
**Решение:** Добавить в `.env` и перезагрузить сервер

### ❌ "Insufficient deposit"

**Причина:** Отправлена меньше TON чем требуется
**Решение:** Отправить точную сумму (заказ 10 + 1% = 10.1 TON)

### ❌ "Contract address not available"

**Причина:** OrderContract еще не развернут
**Решение:** Развернуть контракт через скрипт, затем сохранить адрес через API

### ❌ "Wallet not connected"

**Причина:** Кошелек не подключен к приложению
**Решение:** Нажать "Connect Wallet" в заголовке

### ❌ "Failed to send transaction"

**Причина:** Недостаточно TON для газа
**Решение:** Убедиться что на кошельке есть минимум 0.5 TON

## Проверочный список

- [ ] Контракты скомпилированы (если использовать с исходными файлами .tact)
- [ ] MainContract развернут на блокчейне
- [ ] `TON_MAIN_CONTRACT_ADDRESS` добавлена в `.env`
- [ ] `TON_SERVICE_ADDRESS` установлена (по умолчанию в config.ts)
- [ ] Сервер запущен и инициализировал контракты
- [ ] Кошелек подключен в приложении
- [ ] На кошельке есть достаточно TON дл�� тестирования (минимум 25 TON):
  - 10.1 TON (депозит заказчика)
  - 2 TON (депозит исполнителя)
  - 0.5 TON (газ на транзакции)
  - - буфер на дополнительные тесты

## Успешный тест должен показать:

✅ **Заказчик видит:**

- OrderDepositWidget с суммой депозита
- Кнопка "Send Deposit"
- После отправки: "✓ Deposit sent"
- Кнопка "Complete & Pay" когда исполнитель принял

✅ **Исполнитель видит:**

- OrderDepositWidget с суммой его депозита
- Кнопка "Send Deposit"
- После отправки: заказ перемещается в "in_progress"

✅ **Блокчейн:**

- Транзакции видны в TonScan
- Средства поступают на адреса в точном соответствии с расчетами
- Остаток близко к нулю

✅ **База данных:**

- `Order.contractAddr` сохранен
- `Order.status` обновляется корректно
- Conversation создана для заказа

## Производительность и оптимизация

### Кэширование ко��тракт конфига

```typescript
// Каждый запрос к /api/orders/contracts/config вызывает функцию
// Для оптимизации можно добавить кэширование на 1 час
```

### Параллельные запросы

```javascript
// Получить информацию о заказе и контракте параллельно
Promise.all([
  fetch("/api/orders/{orderId}"),
  fetch("/api/orders/{orderId}/contract-address"),
  fetch("/api/orders/{orderId}/deposit-info"),
]);
```

## Безопасность

⚠️ **Важно:**

1. **Никогда не делиться приватными ключами**
   - Seed фраза должна быть в `.env` с правами доступа 600
   - Не коммитить в git

2. **Validate все адреса**
   - Сервер валидирует адреса через `validateAddress()`
   - Проверьте что используется правильный адрес сервиса

3. **Проверить контракты на аудит**
   - Перед mainnet развертыванием рекомендуется аудит
   - Для тестирования на testnet - достаточно базовых проверок

## Дополнительно

- [CONTRACTS.md](./CONTRACTS.md) - архитектура контрактов
- [DEPLOY_CONTRACTS.md](./DEPLOY_CONTRACTS.md) - подробная инструкция развертывания
- [AGENTS.md](./AGENTS.md) - общая информация о проекте
