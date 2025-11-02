# Развертывание TON Smart Contracts

Подробная инструкция по развертыванию MainContract и OrderContract на блокчейне TON.

## Требования

- Node.js 16+
- TON Wallet с тестовыми TON (для testnet) или реальными TON (для mainnet)
- CLI инструменты для TON

## Установка инструменто��

```bash
# Установить @ton/cli
npm install -g @ton/cli

# Или использовать через npx
npx @ton/cli@latest
```

## Шаг 1: Подготовка контрактов

1. Контракты уже находятся в:
   - `contracts/OrderContract.tact`
   - `contracts/MainContract.tact`

2. Скомпилировать контракты (опционально - можно использовать готовые):
   ```bash
   cd contracts
   # Если есть компилятор @tact-lang/tact
   # tact OrderContract.tact
   # tact MainContract.tact
   ```

## Шаг 2: Развертывание на Testnet (рекомендуется для начала)

### 2.1. Получить testnet TON

1. Перейти на https://testnet-faucet.ton.org/
2. Введите адрес вашего кошелька
3. Получите 5 TON для тестирования

### 2.2. Развернуть MainContract

```bash
# Вариант 1: Используя ton-cli
ton contract deploy contracts/MainContract.ts \
  --init-data '{"service_fee_percent": 1}' \
  --mnemonic "your 24-word seed phrase"

# Вариант 2: Через ton-web3.js (Node.js скрипт)
# Создайте файл deploy-main.js (см. примеры ниже)
node deploy-main.js
```

**Ожидаемый результат:**

```
✓ Contract deployed at: EQD...mainContractAddress...
```

### 2.3. Сохранить адрес MainContract

Скопируйте адрес и добавьте в переменные окружения:

```bash
# .env файл
TON_MAIN_CONTRACT_ADDRESS=EQD...mainContractAddress...
TON_SERVICE_ADDRESS=UQBcLz6eVP6SXz2y2pR1iOPGfbzufOFgwmroTMbQlD9svfSi
```

## Шаг 3: Развертывание OrderContract (опционально)

OrderContract развертывается **автоматически** при создании нового заказа через UI приложения.

Однако, для локального тестирования можно развернуть вручную:

```bash
# Создайте файл deploy-order.js
const { TonClient } = require("@ton/ton");
const { address, mnemonicToWalletKey, keyPairFromSeed } = require("@ton/crypto");

async function deployOrderContract() {
  // ... код развертывания
}

deployOrderContract().catch(console.error);
```

## Пример: Развертывание через Node.js

Создайте файл `scripts/deploy-contracts.js`:

```javascript
const {
  Address,
  beginCell,
  Cell,
  TonClient,
  WalletContractV4,
  internal,
  external,
  SendMode,
} = require("@ton/ton");
const { mnemonicToPrivateKey } = require("ton-crypto");
const fs = require("fs");

const TESTNET_ENDPOINT = "https://testnet.toncenter.com/api/v2/jsonRPC";
const MAINNET_ENDPOINT = "https://toncenter.com/api/v2/jsonRPC";

async function main() {
  // 1. Инициализировать клиент
  const client = new TonClient({
    endpoint: TESTNET_ENDPOINT, // или MAINNET_ENDPOINT
  });

  // 2. Загрузить ключи из seed фразы
  const mnemonic = process.env.TON_MNEMONIC?.split(" ") || [];
  if (mnemonic.length !== 24) {
    throw new Error("Invalid mnemonic: expected 24 words");
  }

  const keyPair = await mnemonicToPrivateKey(mnemonic);
  const wallet = WalletContractV4.create({ publicKey: keyPair.publicKey });
  const walletAddress = wallet.address;

  console.log(`Wallet address: ${walletAddress}`);
  console.log(`Balance: ${await client.getBalance(walletAddress)}`);

  // 3. Загрузить скомпилированный контракт
  // Для MainContract нужно получить .cell файл из компиляции Tact
  const mainContractCode = Cell.fromBoc(
    Buffer.from(require("./contracts/main.compiled").code, "hex"),
  )[0];

  // 4. Создать инит данные
  const initData = beginCell()
    .storeInt(1, 32) // service_fee_percent = 1
    .storeAddress(walletAddress) // owner address
    .storeDict(null) // empty orders map
    .storeInt(0, 32) // order_counter = 0
    .endCell();

  // 5. Создать адрес контракта
  const mainContractAddress = new Address(
    0,
    mainContractCode.hash,
    initData.hash,
  );

  console.log(`Main Contract address: ${mainContractAddress}`);

  // 6. Развернуть контракт
  // ... отправить транзакцию с внешней подписью
}

main().catch(console.error);
```

## Шаг 4: Проверить развертывание

После развертывания проверьте адрес контракта:

```bash
# Проверить адрес через TonScan (testnet)
# https://testnet.tonscan.org/address/{EQD...}

# Проверить через API
curl https://testnet.toncenter.com/api/v2/getAddressInformation?address={ADDRESS}
```

## Шаг 5: Запустить приложение

После развертывания контрактов:

1. Добавить адреса в `.env`:

```env
TON_MAIN_CONTRACT_ADDRESS=EQD...
TON_SERVICE_ADDRESS=UQBcLz6eVP6SXz2y2pR1iOPGfbzufOFgwmroTMbQlD9svfSi
```

2. Перезагрузить сервер:

```bash
npm run dev
```

## Развертывание на Mainnet

**⚠️ ВАЖНО: Перед развертыванием на mainnet:**

1. ✅ Полностью протестировать на testnet
2. ✅ Проверить все расчеты и логику платежей
3. ✅ Использовать свежий адрес проекта (или существующий)
4. ✅ Убедиться что контракт прошел аудит (опционально для небольших проектов)

Процедура развертывания на mainnet идентична testnet, просто используйте:

- `MAINNET_ENDPOINT` вместо `TESTNET_ENDPOINT`
- Реальные TON вместо тестовых
- Проверяйте все адреса в `https://tonscan.org/`

## Решение проблем

### Ошибка: "Invalid code cell"

- Убедитесь что контракт скомпилирован в файл `.cell`
- Проверьте путь к скомпилированному файлу

### Ошибка: "Insufficient balance"

- Убедитесь что на кошельке достаточно TON для газа
- На testnet получите дополнительные TON

### Ошибка: "Address already exists"

- Контракт уже развернут по этому адресу
- Используйте существующий адрес

### Контракт показывает "0xEQB\_..." вместо правильного адреса

- Это нормально - это адрес в другом формате
- Оба формата работают: `EQD...` и `0:...`

## Переменные окружения

```env
# TON Network
TON_MAIN_CONTRACT_ADDRESS=EQD...     # Адрес развернутого MainContract
TON_SERVICE_ADDRESS=UQBcLz6...       # Адрес проекта для комиссии
TON_API_BASE=https://tonapi.io       # API сервер (уже в config.ts)

# Для развертывания (опционально)
TON_MNEMONIC=word1 word2 ... word24  # 24-слова seed фраза
```

## Дополнительные ресурсы

- [TON Documentation](https://ton.org/docs/)
- [Tact Language](https://docs.tact-lang.org/)
- [TON Smart Contracts](https://ton.org/docs/#/learn/smart-contracts)
- [TonScan](https://tonscan.org/) - Explorer для mainnet
- [Testnet TonScan](https://testnet.tonscan.org/) - Explorer для testnet
