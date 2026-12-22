---
title: Руководство по миграции
description: Шаги обновления адаптера через breaking changes.
---

На этой странице собраны шаги, которые хосту нужно выполнить, когда релиз адаптера ломает совместимость. Релизы без
записи здесь ставятся без изменений: поднимите версию и перезапустите сервер.

## Как объявляются breaking changes

- У каждого модуля своя версия (`core/v…`, `api/v…`, `db-sync/v…`), и каждый релиз появляется в
  [changelog](/ru/adapter/changelog/) со своими notes.
- Релиз, который требует действий от хоста, получает раздел на этой странице, новые сверху: какой модуль и версия,
  что изменилось и что делать.
- Документация всегда описывает текущую версию.

## nx-gs-adapter-api 0.172.0, core 0.74.0, protocols 2.7.0: кнопки диалога магазина, дробный процент комиссии

Ломает исходники кода, который строит `HtmlDialog`, `OpenShopScenario` или `BuyFromShopScenario`.

- **`HtmlDialog.buttons`** (`HtmlDialogButton`) обязателен: каждая кнопка и ссылка html по порядку, с `click`, `label` и `type`.
  Сценарий собирает список сам, возьмите его из `OpenShopOutcome.HtmlDialog`.
- **Сценарии принимают функцию вместо проверки:** bypass на входе, `HtmlDialogButton.Type` на выходе. `NOT_ALLOWED`
  отклоняет клик, как раньше `false`; `null` значит, что тип заранее неизвестен, и клик проходит. Функция вызывается и для
  каждой кнопки последней страницы, там с незаполненными полями ввода, поэтому не должна ничего менять.
- **Клик по действию самого клиента** (`link`) отклоняется с `ACTION_NOT_ALLOWED`, а не `WINDOW_CHANGED`.
- **Процент комиссии покупки дробный:** `PercentFeeRules.percent()` и `PercentFeeSettings.percent` — `Double`, от 0.1 до 100 с
  шагом 0.1, `PercentFeeRules.PERCENT` удалён. Берите api и core вместе. Считайте в десятых долях, а не в `double`:
  `ceilDiv(price * round(percent * 10), 1000)`.

## nx-gs-adapter-api 0.171.0, core 0.73.0, protocols 2.6.1: магазины игры из приложения

Ломает исходники, бинарную совместимость и провод `BuyFromShopCommand`, у которой нигде не было обработчика, и исходники
кода, который вызывает конструктор `CharacterSettings`. Берите api и core вместе. Хост без обработчиков отвечает
`UNSUPPORTED_COMMAND`, а новые настройки по умолчанию выключены. Как хост обрабатывает команды:
[страница модуля api](/ru/adapter/modules/nx-gs-adapter-api/#магазины-из-приложения).

- **`BuyFromShopCommand` называет путь к магазину.** Появляются `opener` (`ShopOpener`: NPC или Community Board), `path`
  (до 8 `ShopClick`) и `locale`; `count` становится `amount`; `appFeePercent`, `acceptedAppFee` и `acceptedGameFee`
  удалены. Комиссию хост читает из своих настроек.
- **`BuyFromShopResult`:** `appFee` становится списком `Fee`, пустым, когда комиссии нет; `gameFee` удалён, налог игры входит
  в `paid`.
- **Отказы:** `ShopRefusalReason` заменяет `ShopPurchaseRefusalReason` с другим набором причин, `BuyFromShopRefusal.GAME_FEE`
  удалён. `BuyFromShopRefusal.APP_FEE` несёт список `Fee`.
- **Новая команда `OpenShopCommand`** отвечает `OpenShopResult`: html-диалог или магазин, который открыл последний клик.
- **Новая библиотека `l2-protocol-game-html`** (Java 21, jsoup) читает, кликает и очищает html-диалоги игры: нумерует
  клики, которые называет `path`, и убирает из html bypass-ключи сервера.
- **Настройки:** новые ключи `app.character.shop.*` в
  [файле настроек приложения](/ru/adapter/configuration/#файл-настроек-приложения), читаются через
  `AppRules.character().shop()`. Конструктор `CharacterSettings` принимает `shop` (`ShopSettings`) последним; код на
  `CharacterSettings.builder()` компилируется без изменений.

## nx-gs-adapter-api 0.170.0, protocols 2.5.0: надеть и использовать предмет

Ломает исходники и бинарную совместимость одного конструктора; провод только получает поля. У `ItemTemplate` два новых
nullable-признака, `equippable` и `usable`, конструктор принимает их сразу после `consumable`. Код на
`ItemTemplate.builder()` компилируется без изменений; пересобирать нужно только вызов конструктора.

- **Заполните признаки** в своём `ItemTemplateProvider` по правилам
  [страницы модуля api](/ru/adapter/modules/nx-gs-adapter-api/#надеть-и-использовать-предмет). Пока их нет, приложение не
  предлагает ни одного действия.
- **Обработайте `SetItemEquippedCommand` и `UseItemCommand`** (пакет `kafka.commands.item.use`). Хост без обработчиков
  отвечает `UNSUPPORTED_COMMAND`.

## nx-gs-adapter-api 0.169.0, core 0.72.0, protocols 2.4.0: почта игрока через пакеты клиента

Ломает исходники кода, который использует перечисленные ниже члены, и провод для команд почты игрока, их результатов,
шести событий почты и настроек почты. Берите api и core вместе. **Хост переключается за один релиз:** возьмите новый api,
измените каждый член из списка и перезапустите хост на нём; не отправляйте старые и новые поля рядом. Релиз платформы,
который читает обе формы событий, выходит первым; игровые серверы затем по одному перезапускаются на новый релиз хоста.
`SendMailCommand` и `SendMailResult` не менялись (системная почта — не действие игрока). Старые члены удалены без
deprecated-копии: код, который их называет, не компилируется.

Контракт теперь требует только то, что видит игровой клиент (id других персонажей, содержимое непрочитанного письма и
текстовые лимиты одного хоста в него не входят), поэтому хост внутри сервера и headless-клиент заполняют его одинаково.
Возможность описана на [странице модуля api](/ru/adapter/modules/nx-gs-adapter-api/#почта-игрока-из-приложения).

- **`MailRef`** (`domain.mail`: `mailId`, `expiresAt`) называет одно письмо в каждой команде над существующим письмом и в
  каждом событии жизненного цикла. Сервер может отдать id удалённого письма новому, поэтому личность письма — id вместе
  со сроком. Сравнивайте ref через `equals`, а не срок напрямую: сравниваются
  Unix-секунды, ограниченные максимумом `int`, потому что клиентский пакет несёт знаковое 32-битное поле, и настоящий
  срок после 2038 года никогда не совпал бы с прочитанным из пакета. Живое письмо под этим id с другим сроком —
  `MAIL_NOT_FOUND`, хост не отправляет пакет.
- **`SendPlayerMailCommand`:** `senderCharacterId` становится `characterId` (персонаж, который действует),
  `recipientCharacterId` становится `receiverName` плюс nullable `receiverCharacterId`, `codPrice` становится
  `codAdena`. У `PlayerMailItem` появляется `itemTemplateId`, строка — `itemId`, `itemTemplateId`, `count`; хост
  отклоняет экземпляр, который теперь другого шаблона. Хост, умеющий разрешать имена, отвечает `RECEIVER_NOT_FOUND`,
  если имя теперь принадлежит другому персонажу, чем `receiverCharacterId`; хост, видящий только имена, id игнорирует.
  `SendPlayerMailResult` не менялся.
- **`AcceptMailCommand`:** `receiverCharacterId` становится `characterId`; `mailId`, `expectedSenderCharacterId` и
  `expectedCodAdena` заменены на `mail` (`MailRef`) и nullable `codAdena` — наложенный платёж, на который игрок
  согласился (`null` — без платежа; `0` больше не значение). Письмо с другой суммой — `COD_CHANGED` с живой суммой под
  `MailRefusal.COD_ADENA`, отказ до любого пакета. **`AcceptMailResult`** теряет `mailId` и `codPaidAdena`; `items`,
  `gameFee` и `appFee` остаются.
- **`ReadMailCommand`:** `mailId` становится `mail` (`MailRef`); `characterId` остаётся, это получатель.
- **Новые команды `ReturnMailCommand`, `CancelMailCommand` и `DeleteMailCommand`** (пакет `kafka.commands.mail`),
  привязаны к владельцу через `characterId`. Return и cancel несут `mail`, `ownerVerified`, `deadline` и
  `idempotencyKey`; delete несёт `mail` и `MailDeletionSide side` и, как read, меняет только флаг, поэтому у него нет ни
  ключа, ни deadline. Хост без обработчика отвечает `UNSUPPORTED_COMMAND`. Что игра ответит молчанием, хост решает до
  пакета: системное письмо или письмо без вложений — `MAIL_NOT_RETURNABLE`, delete письма с вложениями —
  `MAIL_HAS_ATTACHMENTS`, письмо, которое эта сторона уже удалила, — `OK`, cancel после того, как получатель забрал
  предметы, — `MAIL_ALREADY_ACCEPTED`. В возвращённом письме персонаж всегда получатель. Delete и read отвечают `OK`
  только после того, как сохранённый флаг прочитан обратно.
- **Один словарь отказов: `MailRefusalReason` и `MailRefusal`** заменяют `SendPlayerMailRefusalReason`,
  `AcceptMailRefusalReason`, `ReadMailRefusalReason` и `SendPlayerMailRefusal`, `AcceptMailRefusal`, `ReadMailRefusal`:
  шесть классов становятся двумя, причина лежит под `MailRefusal.REASON`, а ключи extensions — `itemId`, `side`,
  `requiredAdena` и `availableAdena`, `requiredSlots` и `freeSlots`, `gameFee`, `appFee`, `codAdena`. Javadoc enum
  называет `CommandStatus` каждой причины. Переименованы: `RECIPIENT_NOT_FOUND`, `RECIPIENT_BLOCKED_SENDER` и
  `RECIPIENT_GM_ONLY` становятся `RECEIVER_NOT_FOUND`, `RECEIVER_BLOCKED_SENDER` и `RECEIVER_GM_ONLY`;
  `ITEM_NOT_TRANSFERABLE` становится `ITEM_NOT_MAILABLE`; `RECEIVE_FEE_REQUIRED` становится `GAME_FEE_REQUIRED`;
  `RECIPIENT_INBOX_FULL` и `OUTBOX_FULL` становятся `MAILBOX_FULL`, у которого `side` говорит, чей ящик полон, и
  отсутствует, когда хост не знает. Удалены без отдельной причины: `RECIPIENT_BANNED`, `TOO_MANY_LINES`,
  `ATTACHMENTS_DISABLED`, `MAIL_DELIVERY_FAILED`, `OVERWEIGHT` (`INVENTORY_FULL` покрывает и предел веса, который игра
  не отличает), `RECEIVER_DATA_UNAVAILABLE` и токен `COMMAND_EXPIRED` (прошедший deadline — статус `COMMAND_EXPIRED`
  без причины). Сменился статус: `RECEIVE_FORBIDDEN` переходит из `FORBIDDEN` в `INVALID_STATE`, `ADENA_OVERFLOW` при
  отправке — из `VALIDATION_FAILED` в `INVALID_STATE`. Ключей extensions `requiredWeight` и `freeWeight` больше нет.
  `RESTORE_IN_PROGRESS` в enum нет: восстанавливающийся хост отвечает `INVALID_STATE` с этим кодом,
  повторяемо. Новые: `COD_CHANGED`, `MAIL_ALREADY_ACCEPTED`, `MAIL_HAS_ATTACHMENTS`, `MAIL_NOT_RETURNABLE`,
  `TEXT_TOO_LONG`, `LEVEL_TOO_LOW`, `STORE_OPEN`, `TRADE_OPEN`, `ACTIONS_DISABLED`, `MAIL_SEND_TOO_SOON` (статус
  `RATE_LIMITED`) и остальное из таблицы в javadoc enum. Потребитель старого api, встретивший незнакомую причину на
  команде, которая тратит или перемещает, читает исход как неизвестный, а не как отказ.
- **После отказа или молчания игры** хост сравнивает письмо, его вложения и предметы персонажа по шаблону и количеству с
  состоянием до пакета: без изменений — отказ, изменилось или не доказуемо — `OUTCOME_UNKNOWN`, который никогда не
  выполняется повторно под тем же ключом.
- **`MailSentEvent`** несёт `mail` (`MailRef`), nullable `sentAt`, nullable `type` (`MailType`: `PLAYER` или `SYSTEM`),
  `returned`, `sender` и `receiver` (`MailParty`: nullable `characterId` и `name`), nullable `title` и nullable
  `content` (`MailContent`: `body`, `attachments`, `codAdena`). Он заменяет `mailId`, `senderCharacterId`, `senderName`,
  `receiverCharacterId`, `subject`, `body`, `expiresAt`, `codAmount` и `attachments`. `content = null` значит «пока не
  известно» (headless-хост увидел письмо только в списке), пустые `attachments` — «вложений нет», `sentAt = null` —
  письмо увидели, но не его отправку, `returned = false` ещё и значит «не известно». **У отправителя системного письма
  `characterId = null`, а не `0` и не `-1`:** потребитель, который проверял `0` или `-1`, читает `type`; имя — автор, с
  которым письмо создано, `null`, если автора нет, и никогда не заглушка, которую показывает клиент. Возвращённое письмо
  — `PLAYER`, какой бы код отправителя ни использовал сервер. `codAmount = 0` («нет») теперь `content.codAdena = null`.
- **Хост может отправить `MailSentEvent` повторно для того же письма** под новым `eventId`, когда узнает больше
  (например, содержимое после того, как игрок открыл письмо). Потребитель уведомляет о письме или считает его один раз
  на сервер и `MailRef`.
- **`MailAcceptedEvent`, `MailReturnedEvent`, `MailCancelledEvent`, `MailDeletedEvent` и `MailReadEvent`** несут `mail`
  (`MailRef`) вместо `mailId`. Id персонажей (`claimedByCharacterId`, `returnedToSenderId`, `cancelledByCharacterId`)
  nullable вместо `long`. Хост собирает каждое событие до того, как освободит письмо, поэтому событие удалённой строки
  всё равно несёт её срок. Ключ события остаётся id письма, 8 байт big-endian.
- **`MailItemMovement` и `MailDeletionSide` переезжают** из `kafka.events.mail` в `kafka.events.mail.model`: поправьте
  импорты.
- **`ItemSnapshot.itemId` nullable** (`Long`, и `Builder.itemId(Long)`): `null` только в строке письма хоста, который не
  видит экземпляр, везде в остальном значение есть. Вызовы с примитивным `long` компилируются через boxing, но
  `getItemId()` меняет тип результата, поэтому перекомпилируйте и обрабатывайте `null` везде, где читаете его.
- **`MailSettings`** (`GameSettings.mail`): каждое поле nullable (`null` = не известно), у группы появляются
  `maxTitleLength`, `maxBodyLength` и `maxAttachments` рядом с `feeAdena` и `feeAdenaPerAttachment`. Конструктор
  принимает boxed-значения, аргументов пять. Хост, который знает, что почта работает, но не знает ни одного числа,
  публикует группу со всеми полями `null`; опубликованный `gamesettings` без группы значит, что в сборке почты нет.
- **core 0.72.0** берёт id письма из `mail` для ключа партиции шести событий почты; хосту менять нечего. **protocols
  2.4.0** добавляет пакеты почты и сценарии почты протокола 557 в `l2-protocol-game-p557-packet` и `-mapper`; хост,
  который не использует модули протоколов, это игнорирует.

## nx-gs-adapter-api 0.168.0, core 0.71.0: срок жизни кандидата

Кандидат аугментации предмета применим только в течение срока, общего для сервера и отсчитываемого от его ролла, по
умолчанию 5 минут. Ломает исходники и бинарную совместимость хоста, который строит `AugmentationCandidateRow`, вызывает
`pruneOld()` или конструкторы `RollItemAugmentationResult` и `AugmentationCandidate`. На проводе новые поля обязательны
для читателя на этом api: потребитель на 0.168.0 не прочитает ролл с `CANDIDATE` и кандидата проверки от хоста на
0.167.0, поэтому обновляйте хост раньше потребителя или вместе с ним.
Подъём db-migrations не нужен: колонка `rolled_at` есть с db-migrations 0.11.0.

- **`AugmentationCandidateRow` требует `rolledAt`** (`Instant`): ваши часы в момент ролла. Строка хранит целые секунды
  (дробная часть отбрасывается), хранилище пишет это значение в `rolled_at` вместо своих часов, и `find` его возвращает.
- **`NxAugmentationCandidates.pruneOld(Duration age)` заменяет `pruneOld()` и константу `RETENTION`:** передавайте
  `AppRules.character().itemAugmentation().candidateTtl()`. Строка, у которой receipt ролла ещё открыт, остаётся, как и
  раньше.
- **Новая настройка приложения `app.character.item-augmentation.candidate-ttl-seconds`** (от 30 до 3600, по умолчанию
  300), читается как `ItemAugmentationRules.candidateTtl()`; см.
  [конфигурацию](/ru/adapter/configuration/#файл-настроек-приложения).
  Добавьте её в копию `l2nx-app.properties`, которую вы ведёте. Правило годности сохранённой строки получает ещё одно
  условие: `rolledAt` плюс срок ещё не прошёл. Строка за этим сроком устарела, как любая другая: проверка её не
  возвращает, а применение отвечает `CANDIDATE_CHANGED`.
- **`RollItemAugmentationResult.candidateExpiresAt`** (`Instant`): `rolledAt` кандидата плюс срок, задаётся ровно при
  `outcome = CANDIDATE` (конструктор отклоняет любое другое сочетание). **`AugmentationCandidate.expiresAt`**
  (`Instant`, обязательное): то же значение для сохранённой строки, которую возвращает проверка. Оба конструктора
  принимают новое значение последним параметром; у builder-ов появились `candidateExpiresAt(...)` и `expiresAt(...)`.

## nx-gs-adapter-api 0.167.0, core 0.70.0, db-migrations 0.11.0: аугментация предмета из приложения, `LIFE_STONE`

Ломает исходники и бинарную совместимость только кода, который вызывает конструктор `CharacterSettings`; остальное —
дополнение: хост без новых обработчиков отвечает на команды `UNSUPPORTED_COMMAND`. Берите api, core и db-migrations
вместе: core пишет кандидатов в таблицу, которую создаёт только db-migrations, и забытый подъём db-migrations стартует
чисто и падает на первом ролле.

- **Новые команды `RollItemAugmentationCommand`, `CheckRollItemAugmentationCommand` и
  `ApplyItemAugmentationCommand`** (пакет `kafka.commands.item.augmentation`), их результаты, словарь отказов
  `ItemAugmentationRefusalReason` и исход ролла `AugmentationRollOutcome`. Ролл на чистом предмете сразу вставляет
  аугментацию (`APPLIED`); ролл на аугментированном предмете оставляет его как есть и сохраняет выпавшую аугментацию
  кандидатом персонажа (`CANDIDATE`), которого вставляет применение.
- **Новая возможность хоста `NxAdapter.augmentationCandidates()`** (`NxAugmentationCandidates`): один ожидающий
  кандидат на персонажа в новой таблице адаптера `l2nx_augmentation_candidates`, чтобы оплаченный кандидат пережил
  перезапуск. Правила те же, что у `NxAdapter.commandReceipts()`: методы с `Connection` идут в вашей транзакции, а
  любой вызов бросает исключение, пока схема не мигрирована. Вызывайте её `pruneOld()` рядом с `pruneOld()` квитанций.
- **Новый подтип предмета `EtcItemType.LIFE_STONE`**, его решает только реестр камней жизни: для предмета, который
  публикует ваш `LifeStoneProvider`, ставьте в `ItemTemplate.etcItemType` значение `etcItemType()` его записи
  `LifeStone`, а предмет вне реестра сохраняет подтип, который вы выводите из типа движка. Отправляйте его только после того, как значение знает
  платформа вашего проекта; платформа, которая его не знает, пропускает шаблон предмета.
- **`CharacterSettings` принимает пятый параметр конструктора `itemAugmentation`** (`ItemAugmentationSettings`:
  `enabled` и обязательный `rollFee`; группа nullable: `null` от хоста, чей адаптер старше неё, читается как «на этом
  сервере аугментации предметов нет»). Код, который вызывает конструктор, добавляет аргумент или переходит на builder,
  в котором есть `itemAugmentation(...)`.
- **Новые настройки приложения, по умолчанию выключены:** `app.character.item-augmentation.enabled` и
  `app.character.item-augmentation.roll-fee.*` (`enabled`, `item-template-id`, `item-template-count`); см.
  [конфигурацию](/ru/adapter/configuration/#файл-настроек-приложения). Добавьте их в свою копию `l2nx-app.properties`.
  Хост, который выполняет команды, читает `AppRules.character().itemAugmentation()`.
- db-migrations добавляет таблицу `l2nx_augmentation_candidates` (changesets
  `0025-augmentation-candidates-table-mariadb-mysql` и `0026-augmentation-candidates-table-postgresql`).

## nx-gs-adapter-api 0.166.0: игровой налог при покупке в магазине (`gameFee`)

Аддитивно: ничего не переименовано и не удалено. У `BuyFromShopCommand` ещё нет обработчика, поэтому хост, который
ничего не делает, продолжает работать.

- `BuyFromShopCommand` получает `acceptedGameFee` (`Fee`, `null`, если приложение не показало налог): максимальный
  игровой налог, на который согласился игрок.
- `BuyFromShopResult` получает `gameFee` (`Fee`, `null`, если налога нет): каждый налог, который игра взяла с покупки,
  как в своём окне (налог замка у магазина с налогом). Он не входит ни в `paid`, ни в `appFee`; комиссия приложения
  берётся сверху.
- Новый отказ `GAME_FEE_REQUIRED` (`ShopPurchaseRefusalReason`, `INVALID_STATE`), когда согласие отсутствует или меньше
  налога; требуемый налог лежит под `BuyFromShopRefusal.GAME_FEE` (`"gameFee"`), один объект `Fee`.

## nx-gs-adapter-api 0.165.0, nx-gs-gd-sync-core 0.23.0: каталог магазинов (`ShopProvider`), `BuyFromShopCommand`

Аддитивно: ничего не переименовано и не удалено, хост, который ничего не делает, продолжает работать. Хост без
провайдера не публикует магазины, а хост без обработчика отвечает на новую команду `UNSUPPORTED_COMMAND`. Поднимайте api
и gd-sync-core вместе: gd-sync-core регистрирует новую сущность.

- **Новый провайдер игровых данных `ShopProvider`** (сущность `shop`, запись `Shop` в пакете
  `app.l2nx.gs.adapter.api.kafka.sync.gd.shop`; общие типы лежат в `domain.shop`). Одна запись на каждый магазин,
  загруженный вашим движком, в том виде, в каком его применяет движок (с оверлеями и множителями рейтов): списки
  обмена, списки покупки у NPC и лимитные магазины, с их позициями и способами, которыми игрок открывает магазин в игре.
  Id позиции — тот id, по которому игровой протокол покупает эту позицию. `id` уникален только внутри `type` магазина.
  Пока движок не загрузил магазины, `snapshot()` возвращает `null`; пустая коллекция означает, что на сервере магазинов
  нет, и платформа удаляет все магазины этого сервера. Зарегистрируйте провайдер в `META-INF/services`, как остальные
  провайдеры игровых данных.
- **Новая команда `BuyFromShopCommand`** (пакет `kafka.commands.shop`): покупает позицию магазина `count` раз для
  персонажа вне игры. Этот релиз приносит только контракт: обработчик не обязателен, хост без него отвечает
  `UNSUPPORTED_COMMAND`. Хост, который её реализует, сверяет актуальные ингредиенты с `expectedIngredients`
  (`PRICE_CHANGED`, если они отличаются), забирает ингредиенты и комиссию приложения, выдаёт товары и отвечает
  `BuyFromShopResult`: что оплачено, комиссия и что получено. Каждый отказ наступает до того, как что-либо потрачено, и
  несёт `ShopPurchaseRefusalReason` под `BuyFromShopRefusal.REASON`; `INSUFFICIENT_FEE` дополнительно несёт требуемую
  комиссию под `BuyFromShopRefusal.APP_FEE`. Повтор с тем же `idempotencyKey` не покупает дважды.

## nx-gs-adapter-api 0.164.1, core 0.69.1: стандарт комиссий (`Fee`)

Ломает совместимость на уровне исходников для кода, который использует перечисленные ниже члены, и на wire для команд,
результатов и отказов почты, заточки, вставки атрибута и приватного магазина. Поднимайте api и core вместе. **Хост
переходит за один релиз:** возьмите новый api, переименуйте все члены ниже и перезапуститесь на нём; старые и новые
поля рядом не отправляйте. Первым выходит релиз платформы, который читает обе формы; после него game servers по одному
перезапускаются на новом релизе хоста.

Любая комиссия теперь передаётся одним типом, `app.l2nx.gs.adapter.api.domain.fee.Fee` (`itemTemplateId`,
`itemTemplateCount`, оба положительные; `Fee.of(id, count)`). Нулевая комиссия — `null`, а не `Fee` с количеством `0`.
Старые члены удалены без deprecated-копии: код, который их называет, не компилируется.

- **Почта.** `SendPlayerMailResult.feeAdena` заменён на `gameFee` (почтовый сбор игры, который вы взяли, `null`, если
  нет) и `appFee` (комиссия приложения за отправку, `null`, если нет). `AcceptMailResult.receiveFeeAdena` заменён на
  `gameFee` (плата за получение) и `appFee` (комиссия приложения за приём); `codPaidAdena` остаётся.
  `AcceptMailCommand.acceptedFeeAdena` (`Long`) — теперь `acceptedGameFee` (`Fee`).
- **Заточка.** `EnchantItemResult` и `EnchantItemAttributeResult` получают `appFee`: комиссию приложения за попытку,
  которую вы взяли (для пачки атрибута — сумма по её попыткам), `null`, если комиссия выключена. Передавайте её в
  builders.
- **Приватный магазин.** В `BuyFromPrivateStoreResult` поля `buyerFeeAdena` и `sellerFeeAdena` становятся `buyerAppFee`
  и `sellerAppFee` (`Fee` в адене, `null`, если нет); `SellToPrivateStoreResult` — так же. Поля `buyerFeePercent` и
  `sellerFeePercent` в `BuyFromPrivateStoreCommand`, `SellToPrivateStoreCommand` и командах `StartPrivateStore*`
  становятся `buyerAppFeePercent` и `sellerAppFeePercent`.
- **Отказы.** Ключи extensions `ITEM_TEMPLATE_ID`, `ITEM_TEMPLATE_COUNT` и `FEE_ADENA` в `SendPlayerMailRefusal`,
  `AcceptMailRefusal`, `EnchantItemRefusal` и `EnchantItemAttributeRefusal` заменены на `APP_FEE` (`"appFee"`) и, для
  приёма почты, `GAME_FEE` (`"gameFee"`). Значение — требуемая комиссия одним объектом `Fee`: `appFee` идёт с
  `INSUFFICIENT_FEE`, `gameFee` — с `RECEIVE_FEE_REQUIRED`. Названия причин не меняются.
- **События приватного магазина.** Константы `PrivateStoreMetadataKey` `BUYER_FEE_ADENA`, `BUYER_FEE_PERCENT`,
  `SELLER_FEE_ADENA`, `SELLER_FEE_PERCENT` становятся `BUYER_APP_FEE_ADENA`, `BUYER_APP_FEE_PERCENT`,
  `SELLER_APP_FEE_ADENA`, `SELLER_APP_FEE_PERCENT` (записываемые ключи теперь `buyer_app_fee_adena` и так далее).
  `PrivateStoreFee` удалён: `PrivateStoreMetadata.buyerAppFee` / `sellerAppFee` возвращают `Fee` (адена, `null`, если
  значения нет или оно `0`), а `buyerAppFeePercent` / `sellerAppFeePercent` — `Integer`.
- Настройки не меняются: `FeeRules`, `FeeSettings` и ключи `<префикс>-fee.*` остаются как есть.

См. [nx-gs-adapter-api](/ru/adapter/modules/nx-gs-adapter-api/#комиссия-за-команды-из-приложения).

## nx-gs-adapter-api 0.163.0: безопасные попытки в проверке заточки, полные списки целей заточки

Ломает совместимость на уровне исходников для кода, который вызывает конструкторы `EnchantTarget` /
`EnchantSupportOption` (новый параметр `safe`); код через `builder()` компилируется. Меняется только api: поднимите
его отдельно.

- **`EnchantTarget.safe` и `EnchantSupportOption.safe`** (`Boolean`, nullable): `true`, когда попытка не может
  провалиться, то есть шанс вашего движка равен `100`. Отправляйте его, даже если сервер скрывает сам шанс; `null` —
  только когда сказать нельзя.
- **`targetItemTemplateIds` у `EnchantScroll` / `EnchantSupportItem` теперь полный список**: все шаблоны предметов,
  которые движок принимает для свитка или улучшающего камня, что бы это ни решало (тип, грейд, явный список предметов,
  группа слота свитка, включённая заточка у предмета). Пустой список теперь значит «целей нет», а не «любой предмет
  этого типа и грейда». Считайте его проверкой движка на уровне шаблона по всем шаблонам предметов.

## nx-gs-adapter-api 0.162.0: улучшающие камни и сила после удачи в проверках заточки

Ломает совместимость на уровне исходников для кода, который строит `CheckEnchantItemCommand` с улучшающим камнем или
строит `EnchantTarget` / `AttributeEnchantEntry`. Меняется только api: поднимите его отдельно, core и остальные модули
остаются.

- **`CheckEnchantItemCommand` больше не называет улучшающий камень**: `supportItemId` и `supportItemTemplateId`
  удалены, без deprecated-копии. Вместо этого проверка возвращает все улучшающие камни.
- **`EnchantTarget` несёт `supportOptions`** (`List<EnchantSupportOption>`, новый класс в
  `kafka.commands.item.enchant.model`): каждый стак улучшающего камня персонажа, который ваш engine принимает с этим
  свитком на эту цель, со своим шансом; пустой список, когда не подходит ни один. Собственный `successChancePercent`
  цели — шанс без улучшающего камня. Считайте всё в той же загрузке персонажа, что и цели: для каждой цели прогоните
  проверку engine перед попыткой и расчёт шанса с каждым стаком улучшающего камня персонажа. Headless-клиент, который не
  знает шансов, отправляет `null`.
- **`AttributeEnchantEntry` несёт `nextPower`**, обязательное: сила после одной удачной попытки этим камнем,
  `power < nextPower <= maxPower`. Берите её из шага, который ваш engine добавляет при удаче для этого предмета и
  текущей силы. Пару, у которой следующий шаг перешагнул бы предел, не отдавайте. Код, который строит запись через
  `builder()`, без `.nextPower(...)` компилируется, но падает на `build()` с `IllegalArgumentException`.

## nx-gs-adapter-api 0.161.1, nx-gs-gd-sync-core 0.22.0, core 0.68.0: вставка атрибута, реестр камней атрибута, `AttributeStoneType`

Ломает исходники и бинарную совместимость кода, который импортирует `AttributeItemType` или `ReceivedItem` или
собирает `CharacterSettings`, и провод для подтипов предметов атрибута. Новые команды и новый провайдер — дополнение:
хост без них отвечает на команды `UNSUPPORTED_COMMAND` и не публикует камни атрибута. Берите api, gd-sync и core
вместе: gd-sync публикует новую сущность, core читает новые ключи.

- **`AttributeItemType` переименован в `AttributeStoneType`** (`domain.item`), те же семь констант, deprecated-копии
  нет; `AttributeChance.type` и `AttributeLimit.type` имеют тип `AttributeStoneType`. Исправьте импорты и имя типа.
  Значения на проводе не меняются.
- **`ReceivedItem` переехал в `domain.item`** из `kafka.commands.item.enchant.model`, поля те же, deprecated-копии
  нет. Исправьте импорты.
- **`EtcItemType.SCROLL_ENCHANT_ATTR` заменён на `ATTRIBUTE_STONE`, а `CHANGE_ATTR` — на `ATTRIBUTE_CHANGE_ITEM`**;
  старые константы удалены в этом релизе без deprecated-копии: код, который их называет, не компилируется, а ваш хост
  с этого релиза отправляет только новые значения. Токен смены атрибута вашего движка отображайте в
  `ATTRIBUTE_CHANGE_ITEM` так же, как отображали в `CHANGE_ATTR`. Платформа читает старые значения из уже сохранённых
  игровых данных, пока все игровые серверы не перезапущены на хосте этого релиза; перезапустите их все, чтобы закончить
  переход.
- **Подтип `ATTRIBUTE_STONE` шаблона предмета берётся только из реестра камней атрибута.** Новый провайдер игровых
  данных `AttributeStoneProvider` (сущность `attributestone`, запись `AttributeStone` в пакете
  `app.l2nx.gs.adapter.api.kafka.sync.gd.attribute`): предметы, которые ваш движок принимает как камни атрибута, у
  каждого — атрибут, который он несёт, и тип камня. Постройте один объект реестра из таблицы камней движка (включая
  кастомные таблицы) и дайте провайдеру и вашему `ItemTemplateProvider` читать один и тот же экземпляр: для предмета из
  реестра ставьте `ItemTemplate.etcItemType` равным `etcItemType()` его записи, а предмету, который движок считает
  камнем атрибута, но реестр не содержит, отправляйте `NONE`. Тип камня отображайте тем же маппингом, что и для
  `gamesettings.attribute.limits`. Зарегистрируйте провайдер в
  `META-INF/services/app.l2nx.gs.adapter.api.spi.provider.AttributeStoneProvider`; возвращайте `null` из `snapshot()`,
  пока таблица не загружена, и стройте каждую запись отдельно, пропуская с записью в лог ту, что отверг конструктор.
  Хост без провайдера не отправляет `ATTRIBUTE_STONE`.
- **`CharacterSettings` получает четвёртый параметр конструктора `itemAttribute`** (`ItemAttributeSettings`: `enabled`
  и обязательный `attemptFee`; группа nullable: `null` от хоста, чей адаптер старше неё, читается как «на этом сервере
  нет вставки атрибута»). Код, который вызывает конструктор, добавляет аргумент или переходит на builder, у которого
  появился `itemAttribute(...)`. Хост, сам публикующий снимок, заполняет группу; тот, кто его читает, проверяет `null`.
- **Новые команды `EnchantItemAttributeCommand` и `CheckEnchantItemAttributeCommand`** (пакет
  `kafka.commands.item.attribute`), их результаты, словарь отказов `EnchantItemAttributeRefusalReason` и причины
  остановки `AttributeEnchantStopReason`. Вставка выполняет до `count` попыток подряд и сама останавливается на пределе,
  когда кончаются камни или комиссия, или после `count` попыток.
- **Новые настройки приложения, по умолчанию выключены:** `app.character.item-attribute.enabled` и
  `app.character.item-attribute.attempt-fee.*` (`enabled`, `item-template-id`, `item-template-count`); см.
  [конфигурацию](/ru/adapter/configuration/#файл-настроек-приложения). Добавьте их в копию `l2nx-app.properties`, которую вы
  ведёте. Хост, выполняющий команды, читает `AppRules.character().itemAttribute()`.

## nx-gs-adapter-api 0.160.0, nx-gs-gd-sync-core 0.21.0, core 0.67.0: реестр заточки, `ItemType`, подтипы заточки, комиссия за команды из приложения

Ломает исходники и бинарную совместимость кода, который импортирует `ItemClass`, `EnchantScrollType` или
`EnchantFailureOutcome`, и провод для подтипов заточки предметов, а также исходники кода, который использует
`WellKnownSendPlayerMailReasons`, `WellKnownAcceptMailReasons` или `WellKnownReadMailReasons` (токены отказов почты на
проводе не меняются) или импортирует `PlayerMailItem`. Новые
провайдеры — дополнение. Берите api и gd-sync
вместе: gd-sync 0.21.0 публикует новые сущности, а более старый gd-sync провайдеры игнорирует.

- **`ItemClass` переименован в `ItemType`** (`domain.item`), константы те же — `WEAPON`, `ARMOR`, `ETC`, deprecated-копии
  нет. `ItemTemplate.type` имеет тип `ItemType`. Исправьте импорты и имя типа.
- **`EnchantScrollType` и `EnchantFailureOutcome` переехали в `domain.item`** из
  `kafka.commands.item.enchant.model`. Исправьте импорты. В `EnchantScrollType` добавлен `CURSED` (успех снижает
  уровень заточки на один); хост без таких свитков его не шлёт.
- **`ListEnchantTargetsCommand` / `ListEnchantTargetsResult` переименованы в `CheckEnchantItemCommand` /
  `CheckEnchantItemResult`**, поля те же; тип на проводе — имя класса, переименуйте регистрацию обработчика.
- **Новые провайдеры игровых данных `EnchantScrollProvider` и `EnchantSupportItemProvider`** (сущности `enchantscroll`
  и `enchantsupportitem`, записи `EnchantScroll` и `EnchantSupportItem` в пакете
  `app.l2nx.gs.adapter.api.kafka.sync.gd.enchant`): свитки заточки и предметы поддержки заточки, которые ваш движок
  принимает в окне заточки, с типом предмета и грейдом, которые каждый точит, уровнями заточки, которые он принимает,
  а у свитка — с его типом, исходом неудачи и шагом. Зарегистрируйте их в
  `META-INF/services/app.l2nx.gs.adapter.api.spi.provider.EnchantScrollProvider` и
  `META-INF/services/app.l2nx.gs.adapter.api.spi.provider.EnchantSupportItemProvider`; пока реестр не загружен,
  возвращайте `null` из `snapshot()`. Собирайте каждую запись отдельно и пропускайте отклонённую конструктором
  с записью в лог.
- **Новые константы `EtcItemType`: `ENCHANT_SCROLL_WEAPON`, `ENCHANT_SCROLL_ARMOR`, `ENCHANT_SUPPORT_ITEM_WEAPON`,
  `ENCHANT_SUPPORT_ITEM_ARMOR`.** Они заменяют токены заточки движка. Восемь старых констант
  (`SCROLL_ENCHANT_WEAPON`, `SCROLL_ENCHANT_ARMOR`, `BLESS_SCROLL_ENCHANT_WEAPON`, `BLESS_SCROLL_ENCHANT_ARMOR`,
  `ANCIENT_CRYSTAL_ENCHANT_WEAPON`, `ANCIENT_CRYSTAL_ENCHANT_ARMOR`, `SCROLL_INC_ENCHANT_PROP_WEAPON`,
  `SCROLL_INC_ENCHANT_PROP_ARMOR`) удалены в этом релизе, без deprecated-копии: код, который их называет, не
  компилируется, а ваш хост с этого релиза отправляет только новые значения. `SCROLL_ENCHANT_ATTR` не меняется.
- **Подтип заточки у шаблона предмета берётся только из реестра.** Соберите один объект реестра из реестра заточки
  движка, и пусть оба новых провайдера и ваш `ItemTemplateProvider` читают один и тот же экземпляр. Предмету из реестра
  ставьте в `ItemTemplate.etcItemType` значение `etcItemType()` его записи `EnchantScroll` или `EnchantSupportItem`;
  нигде больше значение `ENCHANT_*` не вычисляйте. Предмет, который движок считает материалом заточки, но которого нет
  в реестре, на вашем сервере им не является: для токена свитка заточки отправляйте `SCROLL`, для токена повышения
  шанса заточки — `NONE`. Хост без провайдеров реестра не отправляет ни одного значения `ENCHANT_*` и понижает так же.
- Исход неудачи свитка заполняйте тем же отображением, которым ваша команда заточки заполняет
  `CheckEnchantItemResult.failureOutcome`. `targetGrade` — обязательный `ItemGrade`: основной грейд, который проверяет движок (`S`
  покрывает и `S80`, и `S84`), `NONE` — только предметы без грейда. `minEnchantLevel` и `maxEnchantLevel` включительные:
  если движок требует, чтобы цель была строго ниже максимума, отправляйте максимум минус один, а без ограничения —
  `null`. `EnchantSupportItem.baseChanceBonusPercent` — процент от базового шанса свитка, а не процентные пункты.
  См. [nx-gs-adapter-api](/adapter/modules/nx-gs-adapter-api/).
- **Комиссия за команды из приложения** (берите core 0.67.0 вместе с api: он читает новые ключи). Новые настройки
  приложения, по умолчанию выключены: `app.character.item-enchant.attempt-fee.*`, `app.mail.send-fee.*`,
  `app.mail.accept-fee.*`, у каждой `enabled`, `item-template-id` и `item-template-count`; см.
  [конфигурацию](/ru/adapter/configuration/#файл-настроек-приложения). Добавьте их в свою копию
  `l2nx-app.properties`. Хост, который берёт комиссию, читает `FeeRules` из `AppRules.character().itemEnchant().attemptFee()`
  и `AppRules.mail()` и отказывает новой причиной `INSUFFICIENT_FEE` (`EnchantItemRefusalReason`,
  `SendPlayerMailRefusalReason`, `AcceptMailRefusalReason`) с extensions `itemTemplateId` и `itemTemplateCount`.
  Предмет комиссии хост проверяет сам: неизвестный ему предмет или предмет, который не складывается в стопку, отказывает в
  команде, которая берёт комиссию, с `FEATURE_DISABLED` (новая причина в обоих перечислениях почты) и пишет ошибку в лог один раз на
  версию правил; см.
  [nx-gs-adapter-api](/ru/adapter/modules/nx-gs-adapter-api/#комиссия-за-команды-из-приложения). Хосту, который комиссию не
  берёт, достаточно оставить ключи выключенными.
- **Причины отказа почты — перечисления.** `WellKnownSendPlayerMailReasons` заменён на `SendPlayerMailRefusalReason`
  (причины) и `SendPlayerMailRefusal` (ключи extensions), `WellKnownAcceptMailReasons` — на `AcceptMailRefusalReason` и
  `AcceptMailRefusal` (ключи `EXT_*` теряют префикс: `EXT_REQUIRED_ADENA` — это `AcceptMailRefusal.REQUIRED_ADENA`),
  `WellKnownReadMailReasons` — на `ReadMailRefusalReason` и `ReadMailRefusal`.
  Токены на проводе те же: хост кладёт `reason.name()` в `extensions.reason`, читатель сравнивает с `name()` и
  по-прежнему терпит незнакомый токен. Deprecated-копии нет.
- **`PlayerMailItem` переехал в `kafka.commands.mail.model`** из `kafka.commands.mail`, поля те же, deprecated-копии
  нет. Исправьте импорты.
- **`ItemEnchantSettings` получает `attemptFee`, а `AppSettings` — `mail`** (`FeeSettings`, `AppMailSettings`; оба
  nullable: `null` от хоста, чей адаптер старше комиссии, читается как «комиссии нет»). Код, вызывающий эти конструкторы,
  добавляет аргумент или переходит на builder. Хост, сам публикующий снимок, заполняет их; читающий проверяет на `null`.

## db-migrations 0.10.1, db-migrator-liquibase5 0.2.3: `result_sequence`, добавленная руками, принимается

Берите оба вместе. db-migrations 0.10.1 добавляет preconditions `sqlCheck`, которые разрешает только
db-migrator-liquibase5 0.2.3: со старым migrator миграция схемы падает при старте и называет changeset.

- **Колонка `l2nx_offline_sessions.result_sequence` может уже существовать.** У хоста, взявшего core 0.65.0 без
  db-migrations 0.10.0, каждое закрытие сессии падает на отсутствующей колонке; оператор может сразу добавить её руками
  (`ALTER TABLE l2nx_offline_sessions ADD COLUMN result_sequence INT NULL, ADD CONSTRAINT
  ck_l2nx_offline_sessions_result_sequence CHECK (result_sequence >= 1)`), и следующий старт пометит changeset
  выполненным.
- **На PostgreSQL changeset называется `0024-offline-sessions-result-sequence-postgresql`**; `0023` теперь только для
  MariaDB и MySQL.
- **db-migrator-liquibase5 больше не приносит `nx-gs-adapter-api`.** Объявите api сами, той же версии, что и ваш
  `nx-gs-adapter-core` (хост, реализующий любой SPI, уже это делает).

## nx-gs-adapter-api 0.159.1, core 0.66.1: заточка предметов, `NO_HEADLESS_SESSION`

Breaking на уровне исходников для кода, который собирает `CharacterSettings`, и на уровне wire для хоста, который
отправляет или читает отказ `NOT_IN_GAME` у телепорта и автоохоты. Новые команды аддитивны: хост без заточки отвечает на
них `UNSUPPORTED_COMMAND`.

- **`NOT_IN_GAME` переименован в `NO_HEADLESS_SESSION`** в `TeleportRefusalReason` и `AutoHuntRefusalReason`, без
  deprecated-копии. Headless-хост отправляет новый токен; код, который сравнивает со старой константой, перестанет
  компилироваться, а потребитель причины от старого хоста видит `NOT_IN_GAME`, пока тот не обновится.
- **`CharacterSettings` получает третий параметр конструктора `itemEnchant`** (`ItemEnchantSettings`, nullable: `null`
  от хоста, чей адаптер старше группы, читается как «заточки на этом сервере нет»). Код, вызывающий конструктор,
  добавляет аргумент или переходит на builder, у которого появился `itemEnchant(...)`. Хост, сам публикующий снимок,
  заполняет группу; читающий её проверяет на `null`.
- **Новые команды `EnchantItemCommand` и `ListEnchantTargetsCommand`**, их результаты и словарь отказов
  `EnchantItemRefusalReason`; см. [nx-gs-adapter-api](/ru/adapter/modules/nx-gs-adapter-api/#заточка-предмета).
- **Новая настройка приложения `app.character.item-enchant.enabled`** (по умолчанию `false`); см.
  [конфигурацию](/ru/adapter/configuration/#файл-настроек-приложения). В шаблон `l2nx-app.properties` адаптера добавлен ключ:
  добавьте его в свою копию.

## nx-gs-adapter-api 0.158.0, core 0.65.0, db-migrations 0.10.0: результаты сессии, пока она идёт, автоохота

Ломающее для хоста, который задаёт `result` в конце сессии или запускает app-сессии. Берите api, core и db-migrations
вместе и только после того, как платформа читает checkpoints: с этого релиза конец сессии несёт последний блок, а не
всю сессию.

- **Новое событие `SessionResultCheckpointEvent`** (семейство `character`, ключ `characterId`): то, что идущая сессия
  накопила с предыдущего блока, с номером `sequence` от 1. Блок без строк не отправляйте.
- **`CharacterPresenceEvent` принимает `resultSequence` и `resultActivity`.** `resultSequence` обязателен всякий раз,
  когда задан `result` (иначе конструктор бросает исключение): номер собственного блока конца: на единицу больше последнего занятого номера (блок,
  который вы отбросили или не смогли отправить, свой номер всё равно занимает), или `1`, если checkpoints вы не
  отправляете. `resultActivity` — основная активность этого блока.
- **Отправляйте конец с `result`, даже если с последнего блока ничего не накопилось** (пустые секции): `result = null`
  означает, что результат неизвестен.
- **Клиентские сессии режьте сами.** Каждые `NxAdapter.sessionResultCheckpointInterval()` (ключ
  `l2nx.session.result.checkpoint-interval-seconds`, по умолчанию 300) и при каждой смене
  `ActivityType.primaryOf(<активности, которые ведёт персонаж>)` забирайте блок recorder, начинайте его заново с пустого
  и публикуйте как checkpoint.
- **App-сессии:** переопределите новый `default`-метод `OfflineSessionHost.cutSessionResult(session)`; подменяйте
  recorder сессии пустым, не переходя на игровой поток. `takeSessionResult` теперь возвращает только накопленное с
  последнего отреза. Хост, который не переопределил `cutSessionResult`, продолжает работать без checkpoints.
- **`SessionResultExperience` принимает `process`:** опыт или SP, которые не объясняет ни один `ExperienceSource`,
  идут с `source = null` и сырым токеном в `process`.
- db-migrations добавляет в `l2nx_offline_sessions` колонку `result_sequence` (changeset
  `0023-offline-sessions-result-sequence`).

## nx-gs-adapter-api 0.157.0, core 0.64.0: смерти и респаун NPC, снимки party и командного канала

Ломающее для хоста, который публикует убийства или респаун боссов либо создаёт `CharacterSnapshot` с party или
командным каналом. Берите api и core вместе: core 0.64.0 регистрирует новые типы событий, а старый core на новом api не
публикует никаких событий.

- **События `raid` заменены семейством `npc`** (пакет `kafka.events.npc`, см.
  [nx-gs-adapter-api](/ru/adapter/modules/nx-gs-adapter-api/)). С этого релиза публикуйте только новые события.
- **`RaidKillEvent` становится `NpcDeathEvent`:** `bossNpcId` → `npcTemplateId`, `instanceId` → `reflectionId`,
  `lastHit` → `killerType` + `killer` / `killerNpcTemplateId`, `RaidActor` → `CharacterSnapshot` в
  `NpcDeathParticipant` / `dropOwner`, `damageDealt` → `damage` (только урон, который игра засчитала для защиты лута),
  `RaidDropItem` → `NpcDeathDrop` (`count` → `itemTemplateCount`); появилась позиция NPC `x`, `y`, `z`; `bossName`, `bossLevel` и `metadata` удалены.
  `participants`, `dropOwner` и `drops` — `null`, если источник их не знает, пустые, если их нет.
- **`BossRespawnSnapshotEvent` становится `NpcRespawnSnapshotEvent`:** `bosses` → `npcs` (обязателен), `npcId` →
  `npcTemplateId`, строковые статусы в нижнем регистре → `NpcRespawnStatus` (`ALIVE`, `IN_COMBAT`, `DEAD`), `schedule`
  (`RecurringSchedule`) → `respawn` (`NpcRespawnRule`: недельные слоты → строки RRULE в `schedule`, `jitterMinutes` →
  `window`, респаун через время после смерти → `delay`); появилось `windowStartAt`; `level` и `metadata` удалены.
  `WellKnownBossStatuses` удалён.
- **`CharacterSnapshot.partyId` / `commandChannelId` становятся `party` / `commandChannel`**: `PartySnapshot`
  (`partyId`, `leaderCharacterId`) и `CommandChannelSnapshot` (`commandChannelId`, `leaderCharacterId`). Id остаётся
  UUID группы хоста; лидер — лидер группы в момент события, `null`, если неизвестен.
- **`KillerType` находится в `domain.world`** и общий для обоих событий смерти; его константы не меняются.

## nx-gs-adapter-api 0.156.0: ссылки на части клан-дивизионов

Ломающее для хоста с клан-дивизионами; хосту без них ничего менять не нужно.

- **`ClanDivisionPartType` переехал** в пакет `domain.clan.division`: обновите импорт.
- **У `ClanDivisionPart` появились `castleIds` и `npcIds`**: замки части `SIEGE` и боссы, которых покрывает общий
  список боссов (`npcId = null`); у остальных частей списки пусты. **`ClanDivisionClan.missing` содержит
  `ClanDivisionPartKey`** (`type` + `npcId`) вместо целых частей.
- **`ChangeClanDivisionsCommand.add` / `remove` — списки `ClanDivisionPartRef`** (`code` дивизиона и ключ части) вместо
  кодов дивизионов: применяйте ровно названные части. `ChangeClanDivisionsResult.divisionCodes` заменён на `parts` — все
  части клана после изменения.
- **На хосте нет правил сочетаний:** `DIVISION_CONFLICT` и `ClanDivisionRefusal.CONFLICTS` удалены. Хост проверяет
  только существование: `UNKNOWN_DIVISION` или новый `UNKNOWN_PART`, оба `VALIDATION_FAILED`, с первой ошибочной ссылкой
  в `ClanDivisionRefusal.PART`. См. [nx-gs-adapter-api](/ru/adapter/modules/nx-gs-adapter-api/).

## nx-gs-adapter-api 0.155.0: телепорт, каст, необязательный `appSession`

Ломающее на уровне исходников для кода, который сам создаёт `CharacterRuntimeDto` или читает `AppSettings`; хосту,
который только отправляет и принимает прежнюю wire-схему, больше ничего менять не нужно, а хост без телепорта отвечает
на новые команды `UNSUPPORTED_COMMAND`.

- **`CharacterRuntimeDto` получает новый последний параметр конструктора `cast`** (`CharacterCast`, `null`, если хост
  не сообщает касты). Код, вызывающий канонический конструктор (провайдеры, тесты), добавляет аргумент; у билдера
  появляется `cast(...)`.
- **`AppSettings.appSession` допускает `null`.** `null` значит, что хост не ведёт сессий приложения. Код, читающий
  `getAppSession()` полученного снимка, проверяет `null`. См. [конфигурацию](/ru/adapter/configuration/#файл-настроек-приложения).
- **Новые команды `TeleportCharacterCommand` и `CancelTeleportCommand` и сущность `teleportbookmarks`**
  (`TeleportBookmarksDbDto`); см. [nx-gs-adapter-api](/ru/adapter/modules/nx-gs-adapter-api/).

## nx-gs-adapter-api 0.154.0: части клан-дивизионов

Ломающее для хоста, который публикует `ClanDivisionSnapshotEvent`; хосту без клан-дивизионов ничего менять не нужно.

- **`ClanDivisionSnapshotEntry.clanIds` заменён** на `parts` (из чего состоит дивизион: `ClanDivisionPart` с `type`
  `SIEGE`, `EPIC_BOSS` или `RAID_BOSS` и `npcId` босса, если хост держит список на каждого босса) и `clans`
  (`ClanDivisionClan`: каждый клан хотя бы с одной частью и части, которых у него нет). Клан с частью частей тоже
  перечисляется: пустой `missing` — член дивизиона. См. [nx-gs-adapter-api](/adapter/modules/nx-gs-adapter-api/).
- Вступление в дивизион, где клан записан частично, должно дописывать недостающие части: так
  `ChangeClanDivisionsCommand` чинит клан.

## nx-gs-adapter-api 0.153.0, core 0.63.0: клан-дивизионы

Аддитивно: хосту без клан-дивизионов ничего менять не нужно.

- **Новое событие `ClanDivisionSnapshotEvent`** и **новая команда `ChangeClanDivisionsCommand`** (пакеты
  `kafka.events.clan.division` и `kafka.commands.clan.division`); см. [nx-gs-adapter-api](/adapter/modules/nx-gs-adapter-api/).
- api и core берутся вместе: core 0.63.0 регистрирует тип события, старый core его не публикует.

## nx-gs-adapter-api 0.152.0, nx-gs-gd-sync-core 0.20.0: каталог мест

Дополнение: хосту без каталога мест менять ничего не нужно.

- **Новый провайдер игровых данных `LocationProvider`** (сущность `location`, записи `Location` в пакете
  `app.l2nx.gs.adapter.api.kafka.sync.gd.location`): места мира (земли, города, охотничьи зоны, этажи подземелий,
  замки) с деревом, уровнями, маркером, локализованными текстами и формой из полигонов. Необязателен: сервер без него
  ничего не регистрирует. Хост, который его реализует, регистрирует его в
  `META-INF/services/app.l2nx.gs.adapter.api.spi.provider.LocationProvider` и возвращает `null` из `snapshot()`, пока
  данные не загружены.
- **Без id.** Место определяется своими `sourceKeys`, а его родитель — любым ключом родителя; платформа держит свои id
  стабильными, сопоставляя ключи с прошлым снимком. Снимок — весь набор мест: место, которого в нём нет, удаляется, а
  пустая коллекция удаляет их все, как у любого провайдера игровых данных.
- Берите api и gd-sync вместе: gd-sync 0.20.0 публикует сущность, а более старый gd-sync провайдер игнорирует.

## nx-gs-adapter-api 0.150.1, core 0.62.1: состав клана, снимки резиденций, лог клана

- **Несовместимо (исходники, бинарно и на проводе).** Синхронизация клана несёт клан целиком, а снимок замка несёт
  осаду одним значением. Старые члены удаляются в том же релизе, без копий с `@Deprecated`. Хост переходит на новую
  форму за один релиз и шлёт только её; core выходит вместе с api.
- **Синхронизация клана.** `ClanDbDto` несёт состав клана: `members` (`ClanMemberDbDto`: id персонажа, имя,
  подразделение как `ClanSubunitType`), `subunits` (`ClanSubunitDbDto`, никогда не `MAIN`), `membersComplete`,
  `leftCharacterIds` и `reputation`. Хост знает всех членов клана: он шлёт полный список с `membersComplete = true` и
  без `leftCharacterIds`. Переименования: `icon` становится `crest`, `allyId` становится `allianceId`, `leaderId`
  становится `leaderCharacterId`; `level` обязателен. `ClanSkillDbDto.id` становится `skillId`. `name` клана и альянса
  не может быть пустым: конструктор его отклоняет, поэтому хост пропускает строку без имени, а не отправляет её.
- **Синхронизация персонажа.** `CharacterDbDto.clanId` удалён: членство передаётся только в синхронизации клана.
  Читайте членов клана и их подразделения как дочерние источники маппинга клана, тогда вступление, выход или смена
  подразделения порождают событие клана.
- **Синхронизация альянса.** `AllianceDbDto.icon` становится `crest`.
- **Снимок замка.** `CastleSnapshotEntry` переносит поля осады в `siege` (`ResidenceSiege`): `nextSiegeAt` становится
  `siege.startsAt`, `registrationEndsAt` становится `siege.registrationEndsAt`, `siegeEndsAt` становится
  `siege.endsAt`, а `schedule` (`RecurringSchedule`) становится `siege.schedule`, строкой RFC 5545
  (`DTSTART:<UTC>Z` + `RRULE:...`, UTC, без `TZID`). Новое поле: `ownedSince`. Пустое `name` резиденции читается как
  `null`.
- **`complete` в каждом снимке резиденций.** `CastleSnapshotEvent` принимает `complete` после `eventId` в
  конструкторе; билдер по умолчанию ставит `false`. Хост перечисляет все резиденции своего вида и ставит
  `complete(true)`: только полный снимок позволяет платформе удалить резиденцию, которой в нём нет.
- **Новые события резиденций.** `FortressSnapshotEvent` (семейство `fortress`) и `ClanHallSnapshotEvent` (семейство
  `clanhall`) устроены как снимок замков. Хост, в сборке которого есть крепости или холлы кланов, публикует их; у холла,
  который берут не осадой, `siege = null`.
- **Лог клана.** `ClanLogEvent` (семейство `clan`, ключ `clanId`) записывает факт истории клана; его `type` это токен
  `ClanLogType`, а скалярные значения лежат в `metadata` под ключами `ClanLogMetadataKey`. Факт о двух кланах (война)
  это два события, по одному на клан.
- **Перенесённые и преобразованные типы.** `ResidenceType` и `SiegeSide` переезжают из `domain.clan` в `domain.residence`:
  обновите импорты. `WellKnownSiegeOutcomes` становится enum `SiegeOutcome`; токены на проводе остаются `captured`, `defended`,
  `draw`, поэтому там, где хост отправлял `WellKnownSiegeOutcomes.CAPTURED`, отправляйте `SiegeOutcome.CAPTURED.key()`.

## nx-gs-adapter-api 0.146.0, core 0.61.0, db-migrations 0.9.0: «мастер-аккаунт» становится `user`

- **Несовместимо (исходники, бинарно и на проводе).** Значение всегда было `initiator.userId` команды, id пользователя
  платформы, поэтому контракт называет его так. Старые члены удаляются в том же релизе, без копий с `@Deprecated`:
  `AppSessionStartRequest.masterAccountId` и `OfflineSession.masterAccountId` (геттер и метод билдера тоже) становятся
  `userId`; `NxAppSessions.findOpenByMasterAccount` и `findLastStartedByMasterAccount` становятся `findOpenByUser` и
  `findLastStartedByUser`; токен на проводе `AlreadyActiveScope.MASTER_ACCOUNT` становится `USER`.
- **Код хоста.** Переименуйте вызовы, методы билдера и геттеры; отказ в старте из-за второй открытой сессии того же
  пользователя отправляйте как `AlreadyActiveScope.USER`.
- **Таблицы хоста.** Changeset'ы `0020`-`0022` модуля `nx-gs-db-migrations` выполняются автоматически миграцией
  адаптера при старте: колонка `l2nx_offline_sessions.master_account_id` становится `user_id`, а в именах двух её
  индексов `master` меняется на `user`; данные строк сохраняются. Хосту ничего делать не нужно, кроме сохранения вызова
  `migrateSchema()` при старте. Хост, читающий колонку собственным SQL, переименовывает её в том же релизе.
- **Файл настроек.** Хост, хранящий у себя ключ `app.phantom.max-per-master-account`, переименовывает его в
  `app.phantom.max-per-user`; алиаса нет.

## nx-gs-adapter-api 0.145.1, core 0.60.1, db-migrations 0.8.1: `ItemSource.PRIVATE_STORE` становится `TRADE`

- **Несовместимо (исходники, бинарно и на проводе).** Источник предмета для сделки в магазине персонажа переименован
  из `PRIVATE_STORE` в `TRADE`; `PRIVATE_STORE` удаляется в том же релизе, без копии с `@Deprecated`. Прямой обмен
  между двумя персонажами остаётся `EXCHANGE`. Обновляйтесь только когда все игровые серверы уже работают на релизе,
  который шлёт `EXCHANGE` (api 0.142.0), чтобы `TRADE` никогда не значил две вещи одновременно.
- **Код хоста.** Сделку в магазине записывайте в результат сессии как `ItemSource.TRADE`.
- **Таблицы хоста.** Changeset `0019` модуля `nx-gs-db-migrations` выполняется автоматически миграцией адаптера при
  старте: `source` предмета `PRIVATE_STORE` в сохранённых результатах сессий `l2nx_offline_sessions` становится
  `TRADE`. Хосту ничего делать не нужно, кроме сохранения вызова `migrateSchema()` при старте.

## nx-gs-adapter-api 0.142.0, core 0.59.0, db-sync 0.16.0, gd-sync 0.19.0, db-migrations 0.7.0: контракт, не зависящий от хроник

- **Несовместимо (исходники, бинарно и на проводе).** Контракт персонажа больше не предполагает одну линейку игры:
  классы и расы покрывают все хроники, класс везде — `CharacterClassRef`, а ряд словарей переименован по канону
  платформы. Старые члены удаляются в том же релизе, без копий с `@Deprecated`. Хост переходит на новую форму одним
  релизом и шлёт только её; перечисленные модули адаптера выходят вместе с api.
- **Ключи настроек приложения.** `app.session.private-store.enabled` и `app.session.private-store.start-cooldown-minutes`
  становятся `app.session.trade.enabled` и `app.session.trade.start-cooldown-minutes`. **Файл со старым ключом
  отклоняется целиком**, и тогда все типы сессий приложения остаются выключенными: выкладывайте переименованный
  `l2nx-app.properties` вместе с обновлением. В `AppRules` группа `privateStore()` становится `trade()`; поле снимка
  настроек `privateStore` становится `trade`, а `PrivateStoreSessionSettings` / `PrivateStoreSessionRules` —
  `TradeSessionSettings` / `TradeSessionRules`.
- **Класс в каждом носителе класса.** Класс персонажа — `CharacterClassRef` (`clazz` + `tier`), а не голый токен
  `CharacterClass` и не id класса хоста. На проводе строка-токен становится объектом: `"WARG"` становится
  `{"clazz": "WARG", "tier": "SECOND"}`. Это `CharacterDbDto.classId` / `baseClassId`, `CharacterClassDbDto`,
  `CharacterRuntimeDto.classId`, `ChangeCharacterClassCommand.clazz`, `ChangeCharacterClassResult`, `SkillLearn.clazz`,
  `GearScoreContribution.classIds`, `ClassTemplate` (ссылка-идентичность + `race`, `parentClazz` ссылкой) и события
  олимпиады и героя (`clazz`, `opponentClazz`; их `classId` / `opponentClassId` хоста удалены). `pk` конверта
  `classtemplate` больше не порядковый номер класса: в него упакованы токен, тир и раса.
- **Новые значения.** `CharacterClass` покрывает классы всех хроник, у `CharacterClassTier` появляется `FOURTH`, у
  `CharacterRace` — `ERTHEIA`, `SYLPH` и `HIGH_ELF`. У `SessionSource` и `AdapterType` появляется `HEADLESS`.
  Потребитель с исчерпывающим `switch` по этим enum добавляет новые константы.
- **Переименованные словари.**

  | Тип                       | Было                                                             | Стало                                                                                        |
  | ------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
  | `LogoutReason`            | `OFFLINE_PRIVATE_STORE`                                          | `OFFLINE`                                                                                    |
  | `LogoutReason`            | `APP_TIME_UP`, `APP_STOPPED`, `APP_STOPPED_BEFORE_RESTORE`       | `TIME_UP`, `STOPPED`, `STOPPED_BEFORE_RESTORE`                                               |
  | `LogoutReason`            | `APP_LOGIN`                                                      | `CLIENT_LOGIN`                                                                               |
  | `LogoutReason`            | остальные причины `APP_*` (`APP_OUT_OF_BAIT`, `APP_NO_ROD`, ...) | то же имя без `APP_`; `APP_SOLD_OUT` сливается в `SOLD_OUT`                                  |
  | `ActivityType`            | `PRIVATE_STORE`, `OFFLINE_PRIVATE_STORE`                         | `TRADE`, `OFFLINE_TRADE`                                                                     |
  | `ActivityType`            | `AUTOFARMING`, `AUTOMACRO`; `READING` удалён                     | `AUTO_HUNT`, `AUTO_MACRO`; новый `OFFLINE_AUTO_HUNT`                                         |
  | `ServerOnlineBucket`      | `OFFLINE_PRIVATE_STORE`                                          | `OFFLINE_TRADE`                                                                              |
  | `AppSessionRefusalReason` | `IN_PRIVATE_STORE`, `KARMA`                                      | `IN_TRADE`, `NEGATIVE_REPUTATION`                                                            |
  | `PremiumService`          | константы `WellKnownServices` (`KARMA_RECOVER`, `karma_recover`) | enum `PremiumService` (`REPUTATION_RECOVER`, `reputation_recover`)                           |
  | `SkillEffectType`         | `MODIFY_KARMA`                                                   | `MODIFY_REPUTATION`, дельта со знаком репутации: эффект, прибавляющий N кармы, шлётся как -N |
  | `ItemSource`              | `TRADE`                                                          | `EXCHANGE` (`PRIVATE_STORE` пока остаётся)                                                   |

  Ключ метаданных использования `lots` теперь относится к строкам `TRADE` и `OFFLINE_TRADE`. Замените старые имена в
  коде хоста и в хранимых или потребляемых данных, где они встречаются.

- **Репутация и intention.** `CharacterDbDto.karma` становится `reputation` со знаком: хост HighFive шлёт `-karma`.
  `CharacterRuntimeDto.aiStatus` (свободный токен) становится `intention` (enum `Intention`: `IDLE`, `ACTIVE`, `SIT`,
  `ATTACK`, `CAST`, `MOVE_TO`, `FOLLOW`, `PICK_UP`, `INTERACT`); токен, которого нет в enum, — `null`.
- **Типизированные блокировки.** `CharacterLockDbDto.lockType`, `UpsertCharacterLockCommand.lockType` и
  `CharacterLockState.lockType` — `CharacterLockType` (`IP`, `HWID`, `ITEM`) вместо строки.
- **Длинные id персонажей.** Каждый id персонажа в api — `long` (revive, смена класса, офлайн-рыбалка, команды и
  сессии магазина приложения, `AppSessionCheckResult.blockedByCharacterId`, `CharacterActivityUsagesDto.characterId`,
  SPI сессий приложения). На проводе это в любом случае JSON-число.
- **Событие смерти.** `CharacterDeathEvent` шлётся при каждой смерти, а не только при смерти без присмотра, и несёт
  типизированные поля вместо карты `metadata`: `character` (`CharacterSnapshot`; ключ партиции —
  `character.characterId`), `killerType` (`CHARACTER`, `NPC`, `SELF` или `null`, если смерть не удаётся
  атрибутировать), `killer` (`CharacterSnapshot`, только с `CHARACTER`), `killerNpcId` (только с `NPC`),
  `pvpKillType` (`PVP`, `PK`) и `pvpKillContext` (`OPEN_WORLD`, `SIEGE`, `OLYMPIAD`, `DUEL`, `PVP_ZONE`, `EVENT`) при
  убийце-персонаже, а также `activity` (`AUTO_HUNT`, `AUTO_MACRO`) вместо метаданных `farm_mode`. Удалены:
  `metadata`, `WellKnownDeathMetadata`, `WellKnownKillerTypes`, `WellKnownFarmModes`; новые типы — `CharacterSnapshot`,
  `ClanSnapshot` и `AllianceSnapshot` в `domain`.
- **Heartbeat.** `HeartbeatEvent.adapterType` (`AdapterType`: `GAME_SERVER`, `HEADLESS`) обязателен; core шлёт
  `GAME_SERVER`. `enabledModules` на проводе необязателен.
- **Удалённые держатели констант.** `WellKnownAiStatuses`, `WellKnownCharacterLockTypes`, `WellKnownDeathMetadata`,
  `WellKnownFarmModes`, `WellKnownKillerTypes` и `WellKnownServices` удалены; используйте enum выше.
- **Таблицы хоста.** Changeset'ы `0015`-`0018` модуля `nx-gs-db-migrations` выполняются автоматически миграцией
  адаптера при старте: id персонажей в `l2nx_offline_sessions` и `l2nx_command_receipts` становятся `bigint`,
  хранимые значения `activity` и `end_reason` в `l2nx_offline_sessions` переписываются на новые имена и получают
  `CHECK`, а `source` предмета `TRADE` в сохранённом результате сессии становится `EXCHANGE`. Сохранённые квитанции
  смены класса не конвертируются. Хосту ничего делать не нужно, кроме сохранения вызова `migrateSchema()` при старте.

## nx-gs-adapter-api 0.141.0: переименованы константы `Stat` семейства атаки

- **Несовместимо (исходники, бинарно и на проводе).** В enum `Stat` константы `ATK_SPD`, `ATK_RANGE` и `ATK_ANGLE`
  переименованы в `P_ATK_SPD`, `P_ATK_RANGE` и `P_ATK_ANGLE`. Замените старые имена в коде хоста и в хранимых или
  получаемых данных, где есть имя константы (карты статов с ключом `Stat`); потребитель, который всё ещё шлёт или
  ожидает старые имена, не сможет их разобрать.
- Новое: `P_ATK_RADIUS` и `P_ATK_DIRECTION`.

## nx-gs-adapter-api 0.140.0, nx-gs-adapter-core 0.58.0: сгруппированные настройки приложения, ключи `app.session.*` и `app.character.*`, `ChangeCharacterClassCommand`

- **Несовместимо (исходники, бинарно, на проводе и в файле).** Ключи [файла настроек приложения](/adapter/configuration/#app-settings-file)
  строятся как `app.<domain>.<feature>.<field>`, а `AppRules` и публикуемый снимок настроек следуют тем же группам.
  Переименуйте ключи в `l2nx-app.properties`:

  | Старый ключ                                                                                                                                        | Новый ключ                                       |
  | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
  | `app.session.recent-logout-minutes`                                                                                                                | `app.session.recently-left-game-minutes`         |
  | `app.fishing.*` (`enabled`, `start-cooldown-minutes`, `min-duration-minutes`, `max-duration-minutes`, `float-distance`, `spot-order`, `spot-pool`) | `app.session.fishing.*`                          |
  | `app.private-store.*` (`enabled`, `start-cooldown-minutes`)                                                                                        | `app.session.private-store.*`                    |
  | `app.phantom.title.*` (`text`, `color`)                                                                                                            | `app.session.phantom.title.*`                    |
  | `app.restore.*` (`batch-size`, `batch-pause-millis`)                                                                                               | `app.session.restore.*`                          |
  | `app.history.retention-days`                                                                                                                       | `app.session.history.retention-days`             |
  | `app.shutdown.result-millis-per-session`                                                                                                           | `app.session.shutdown.result-millis-per-session` |
  | `app.revive.*` (`enabled`, `town.mode`, `town.spot-pool`)                                                                                          | `app.character.revive.*`                         |

  `app.session.restart-window-minutes`, `app.session.return-threshold-minutes` и `app.chat.*` названий не меняют. Новый
  ключ `app.character.class-change.enabled` (по умолчанию `false`) включает `ChangeCharacterClassCommand`.

- **Файл со старым ключом отклоняется целиком**, и тогда все функции приложения остаются выключенными. Поставьте
  переименованный файл вместе с обновлением: ядро и файл меняются в одном рестарте.
- **Возрождение теперь выключено по умолчанию.** `app.character.revive.enabled` по умолчанию `false` (было `true`).
  Сервер, который предлагает возрождение, задаёт `app.character.revive.enabled=true` явно.
- **`AppRules` сгруппирован.** Читайте `appSession()` (`recentlyLeftGameMinutes()`, `restartWindowMinutes()`,
  `returnThresholdMinutes()` и группы `phantom()`, `fishing()`, `privateStore()`, `restore()`, `shutdown()`,
  `history()`), `character()` (`revive()`, `classChange()`) и `chat()` вместо плоских геттеров с префиксом функции:
  `fishingMinDurationMinutes()` становится `appSession().fishing().minDurationMinutes()`, `reviveEnabled()` —
  `character().revive().enabled()`, `chatEnabled()` — `chat().enabled()`. `sessionTypeEnabled(...)`, `SESSION_TYPES` и
  `needsSpotPool` удалены: проверяйте `enabled()` группы того типа сессии, который запускаете (например,
  `appSession().fishing().enabled()`). `AppSessionTypeSettings` удалён из снимка настроек.
- **Потребители с провода.** Снимок настроек `APP` сгруппирован: `appSession` (с группами `fishing`, `privateStore` и
  общими значениями), `character` (`revive`, `classChange`) и `chat`; плоских полей в корне и списка `sessionTypes`
  больше нет. Потребитель, читающий старую форму, переключается в том же релизе.
- Новое: `ChangeCharacterClassCommand`, `ChangeCharacterClassResult`, `ClassChangeRefusalReason`. Хост без
  зарегистрированного обработчика отвечает, как на любую неизвестную команду.

## nx-gs-adapter-api 0.139.0, gd-sync 0.18.0: `ItemSkillType`, `SoulCrystal`, статы экономии зарядов и MP

- **Несовместимо (исходники, бинарно и на проводе).** `ItemOptionTrigger` удалён. Скиллы шаблона предмета и опции
  предмета используют один словарь `ItemSkillType` (`domain.item`): `EQUIPPED`, `EQUIPPED_ENCHANT`,
  `EQUIPPED_BLESSED`, `ON_EQUIP`, `ON_UNEQUIP`, `ON_USE`, `ON_PHYSICAL_HIT`, `ON_NORMAL_ATTACK_CRITICAL_HIT`,
  `ON_MAGIC_SKILL_CAST`. Константа без префикса — скилл, который держится, пока выполняется условие; константа с `ON_` —
  разовый каст на этом событии.
- `ItemSkillRef`: `type` теперь `ItemSkillType`, а не открытая строка, токен движка переезжает в новое обязательное
  поле `typeRaw`. Новое `minEnchantLevel` задаётся ровно у `EQUIPPED_ENCHANT`; `chancePercent` (`[0, 100]`) задаётся
  ровно у событий с шансом `ON_PHYSICAL_HIT`, `ON_NORMAL_ATTACK_CRITICAL_HIT` и `ON_MAGIC_SKILL_CAST`.
- `ItemOptionSkill`: `trigger` заменён на `type` и обязательное `typeRaw`. `ATTACK` становится `ON_PHYSICAL_HIT`,
  `MAGIC` — `ON_MAGIC_SKILL_CAST`, `CRITICAL` — `ON_NORMAL_ATTACK_CRITICAL_HIT`, выданный скилл без триггера —
  `EQUIPPED`. Опция не может быть `EQUIPPED_ENCHANT`: у неё нет поля для порога.
- Задавайте `type`, только когда токен движка означает ровно эту константу; иначе оставьте `null` и сохраните токен в
  `typeRaw`. `typeRaw` никогда не пустой: где у движка нет токена, это имя конструкции движка, из которой выведен тип.
  Билдеры отвергают нарушенную пару у известного типа (удерживаемый скилл с шансом, `EQUIPPED_ENCHANT` без порога);
  конструкторы отвергают только пустой `typeRaw` и шанс вне диапазона. Собирайте каждый предмет и каждую опцию
  отдельно и пропускайте отвергнутые со строкой в логе, а не весь снапшот.
- **Несовместимо (исходники, бинарно и на проводе).** `SoulCrystalTemplate` и `SoulCrystalTemplateProvider`
  становятся `SoulCrystal` (пакет `kafka.sync.gd.soulcrystal`) и `SoulCrystalProvider`; `id` становится
  `itemTemplateId`, имя сущности — `soulcrystal`. `snapshot()` возвращает `null`, пока данные не загружены, и пустую
  коллекцию, только когда в сборке нет кристаллов души.
- В `Stat` появились `REDUCED_SOULSHOT_COUNT`, `REDUCED_SOULSHOT_CHANCE`, `REDUCED_MP_CONSUME_COUNT` и
  `REDUCED_MP_CONSUME_CHANCE` — ключи `stats` шаблона предмета: когда свойство оружия срабатывает на атаке (шанс в
  процентах), оружие тратит `count` зарядов души или MP вместо обычного количества. Разделите пару движка «шанс,
  количество» на два ключа и отправляйте оба или ни одного; у оружия без этого свойства нет ни одного, никогда не `0`.
- Что сделать: возьмите api 0.139.0 и gd-sync 0.18.0 вместе (gd-sync 0.17 ссылается на удалённый провайдер),
  переведите токены движка в `ItemSkillType` с `typeRaw` рядом, переименуйте провайдер и его файл
  `META-INF/services/app.l2nx.gs.adapter.api.spi.provider.SoulCrystalProvider` и отправляйте ключи экономии. Пока
  игровой сервер не перезапущен на новом релизе хоста, платформа держит его опции предметов и кристаллы души по
  последнему принятому снапшоту.

## nx-gs-adapter-api 0.138.0: `FishingLimits` без билдера

- **Несовместимо (исходники и бинарно).** У `FishingLimits` нет билдера: незаданный лимит читался как «выключен».
  Используйте конструктор.
- Недопустимый `blockedByCharacterId` в `AppSessionCheckResult` читается как `null` и больше не ломает ответ.

## nx-gs-adapter-api 0.137.0 и 0.137.1: `blockedByCharacterId`, группа настроек `fishing`

- `AppSessionCheckResult` и `extensions` отказа команды сессии из приложения получили `blockedByCharacterId`: персонаж,
  который занимает слот. `GameSettings` получил nullable-группу `fishing` с действующими лимитами рыбалки.
- **Несовместимо (исходники и бинарно).** Конструкторы `AppSessionCheckResult` и `GameSettings` принимают на один
  аргумент больше. Собирайте их через `builder()`.

## nx-gs-adapter-api 0.135.0, db-sync 0.15.2: прежние имена полей бана сняты

- **Breaking (source, binary и wire).** Удалены `targetType` / `targetValue` / `targetName` и `reason` у `BanCommand`,
  `UnbanCommand` и `BanDbDto`, `removedBans` у `UnbanResult` и `WellKnownBanTargetTypes` вместе с `HARD`. На wire
  передаются только `subjectType` / `subjectValue` / `subjectName`, `publicReason` и `unbannedBans`.
- Чтобы прочитать команду платформы, хосту нужен api 0.134.0 или новее: прежних имён платформа больше не пишет.
- Что сделать: перейти на новые имена и убрать ветку `HARD` из обработчиков бана: `HARD` — неизвестный `subjectType`,
  ответ на него `VALIDATION_FAILED`.

## nx-gs-adapter-api 0.134.0, db-sync 0.15.1: `publicReason`

- `BanCommand` и `BanDbDto` получают `publicReason` — причину бана, которую видит игрок. `reason` помечено `@Deprecated`
  и ещё работает; его уберёт следующий релиз вместе с `target*`.
- На wire уходят оба имени: читатель берёт `publicReason`, иначе `reason`; сеттер билдера любого имени пишет оба. Хост и
  платформа любой версии понимают друг друга.
- **Ломает исходники и бинарную совместимость.** Конструкторы для JSON у обоих классов получили ещё один аргумент.
  Стройте объекты через `builder()`.
- Что сделать: перейти на `getPublicReason()` и `publicReason(...)`.

## nx-gs-adapter-api 0.133.0, db-sync 0.15.0: субъект бана (`subject*`), `unbannedBans`, бан входа по IP или HWID отключает

- **Новые поля.** `BanCommand`, `UnbanCommand` и `BanDbDto` получили `subjectType` / `subjectValue` (`BanDbDto` — ещё
  `subjectName`) со словарём `WellKnownBanSubjectTypes`: `CHARACTER`, `ACCOUNT`, `IP`, `HWID`. `UnbanResult` получил
  `unbannedBans`. `targetType` / `targetValue` / `targetName`, `removedBans`, `WellKnownBanTargetTypes` и его `HARD`
  помечены `@Deprecated` и пока работают; их снимет более поздний релиз, у него будет свой раздел на этой странице.
- На wire передаются оба имени. Читатель берёт одну пару целиком: `subject*`, если задан `subjectType`, иначе `target*`;
  так же читаются `unbannedBans` и `removedBans`. Геттер любого имени отдаёт выбранную пару, сеттер билдера любого имени
  пишет обе, поэтому хост на старой сборке и платформа любой версии понимают друг друга.
- **Breaking (source и binary).** Позиционных конструкторов `BanCommand`, `UnbanCommand`, `UnbanResult` и `BanDbDto`
  только с прежними полями больше нет; единственный оставшийся конструктор принимает поля обоих имён и нужен для чтения
  JSON. Собирайте все четыре класса через `builder()`.
- **Новое правило хоста.** Бан `GAME_LOGIN` с субъектом `IP` или `HWID` отключает всех игроков, подключённых с этим значением, а
  не только отказывает в следующем входе. Хост, который правило ещё не выполняет, применяет такой бан со следующего
  входа.
  Персонажа в мире без клиента (оффлайн-торговец) снимает его собственный бан `CHARACTER` или `ACCOUNT`.
- `HARD` по-прежнему принимается: обработчик разворачивает его в баны персонажа, аккаунта, IP и HWID, пока он не снят.
- Что сделать: замените вызовы позиционных конструкторов билдерами, перейдите на имена `subject*` и `unbannedBans` и
  выполните в обработчике бана правило выше. Вместе с api берите nx-gs-db-sync-core 0.15.0: он обнуляет
  значения-заглушки IP и HWID под обоими именами.

## nx-gs-adapter-core 0.57.0, nx-gs-adapter-api 0.132.0: тип команды регистрируется один раз

- **Breaking (поведение).** `NxCommands.on(...)` бросает `IllegalStateException`, когда простое имя класса команды уже
  зарегистрировано: тот же класс зарегистрирован дважды или два класса с одинаковым простым именем. Раньше последняя
  регистрация молча заменяла первую. Исключение доходит до `onConnect` модуля, и модуль переходит в `FAILED`, если не
  перехватит его. Модуль, перешедший в `FAILED` в `onConnect` или `start`, теряет все обработчики команд, которые он
  зарегистрировал. Запасной `ctx.commands()` контекста без runtime команд (api 0.132.0) так же отказывает в занятом
  типе.
- Команды читаются только после того, как все модули подключились и стартовали, поэтому команда, ждущая в топике, не
  получает ответ «не поддерживается», пока обработчики ещё регистрируются.
- Собственные классы команд хоста, которых нет в каталоге платформы, несут в простом имени префикс, свой для хоста,
  чтобы никогда не занять имя команды платформы — ни нынешней, ни будущей.
- Consumer group команд теперь выводится из топика команд, который выдаёт платформа. У игрового сервера группа
  прежняя, его закоммиченная позиция сохраняется; делать ничего не нужно.
- Что сделать: регистрируйте каждый класс команды один раз и переименуйте собственный класс команды, чьё простое имя
  совпадает с командой платформы или не несёт префикса хоста. Хосту, который регистрирует каждый тип один раз, менять
  ничего не нужно.

## nx-gs-adapter-api 0.131.0, db-sync 0.14.0, runtime-sync 0.7.0: полные строки банов в `BanResult` и `UnbanResult`, время чтения в `SyncEvent`

- **Breaking (wire и source).** Поля `BanResult.banIds` больше нет. `BanResult.bans` обязательно, никогда не пусто и
  перечисляет каждую строку бана, которую хост создал, продлил или нашёл, включая shadow-бан чата; каждая `BanRecord` —
  `{source, row}`: `source` — строковый токен словаря `BanSource` (`STANDARD`: `row.id` — id строки таблицы банов хоста,
  как у sync-сущности `ban`; `SHADOW`: `row.id` — id персонажа, как у sync-сущности `shadowban`), `row` — `BanDbDto` в том
  виде, в каком строка стоит после команды, той же формы, что несёт sync-стрим банов. Полей `BanRecord.id` и
  `BanRecord.expiresAt` больше нет: срок — `row.expiresAt`.
- **Breaking (wire и source).** Полей `UnbanResult.removedBanIds` и `UnbanResult.removed` больше нет.
  `UnbanResult.removedBans` обязательно и перечисляет снятые строки как `BanRef` `{source, id}`, где `source` — строковый
  токен, в тех же пространствах id; пусто, когда ничего не совпало (успех без изменений, о котором раньше сообщало
  `removed = false`).
- `source` — строка, чтобы потребитель сохранял весь результат, когда более новый хост пришлёт ещё не известный ему токен:
  `BanSource.fromToken` читает такой токен как `null`. Билдеры принимают и константу `BanSource`.
- Оба результата получили обязательное поле `observedAt` — время хоста, когда строки наблюдались после правки (для
  no-op — когда хост их нашёл). По нему платформа
  упорядочивает ответ относительно sync-стрима банов, поэтому берите его с часов хоста сразу после правки, а не из
  команды.
- Конструкторы отклоняют отсутствующие `bans` / `removedBans` / `observedAt`, пустой `bans`, список с `null` и
  отсутствующий или пустой `source`.
- Берите вместе с ним nx-gs-db-sync-core 0.14.0 и nx-gs-runtime-sync-core 0.7.0: их `SyncEvent.timestampEpochMs` теперь
  — момент чтения строки по часам хоста, а не время публикации, поэтому платформа может упорядочить sync-события
  относительно `observedAt`. Форма на wire не изменилась, хосту для них ничего менять не нужно.
- Что сделать: обработчики бана и снятия бана возвращают каждую затронутую строку с её источником, включая shadow-бан
  чата, и проставляют `observedAt`. Хост на старой сборке продолжает работать: платформа читает его ответы в старой
  форме, пока он не перезапущен на новой.

## nx-gs-adapter-api 0.129.1: срок бана в `BanResult`, повторный бан продлевает

- В `BanResult` появилось поле `bans`: строки из `banIds` в том же порядке, каждая — `BanRecord` `{id, expiresAt}` со
  сроком, который строка несёт после команды (`expiresAt` `null` — бессрочный). Отсутствие `bans` платформа читает
  как «срок не сообщён».
- **Breaking (source).** Конструктор `BanResult` принимает `bans` новым вторым параметром и отклоняет список, id
  которого не совпадают с `banIds`, и список `banIds` с `null`. Код, который собирает `BanResult` через builder, компилируется без изменений.
- Новое правило хоста для `BanCommand`: если есть действующий бан той же цели и того же `banType`, хост продлевает его
  до нового срока и возвращает его id, когда новый срок кончается позже или бессрочный, иначе возвращает его как есть.
  Срок никогда не сокращается; новую строку хост создаёт, только когда действующего бана нет. Поэтому повтор команды с
  тем же `expiresAt` идемпотентен без ключа.
- Что сделать: обработчик бана применяет это правило и заполняет `bans` для каждой возвращённой строки с её
  действующим сроком.

## nx-gs-adapter-api 0.128.0, nx-gs-adapter-core 0.56.0: анонсы платформы через `SendChatMessageCommand`

До core 0.55.1 каждой команде `OwnerVerified` был нужен инициатор `user`, поэтому сообщение, которое платформа
отправляет в чат от своего имени (анонс по расписанию, без `senderCharacterId`), отклонялось с `VALIDATION_FAILED`
(`invalid-initiator`) и не доходило до игрового чата.

- У `OwnerVerified` появился метод по умолчанию `ownerScoped()`: `true`, когда команда действует от имени персонажа
  игрока. Только такой команде нужен `source = user`, и её `initiator.getUserId()` по-прежнему владелец.
- `SendChatMessageCommand.ownerScoped()` равен `true` только при заданном `senderCharacterId`. Без него инициатором
  может быть сервис платформы, и `getInitiator().getUserId()` равен `null`.
- Что сделать: обновить оба модуля вместе. Обработчик чата, который читает `getUserId()` для анонса (аудит, лимиты),
  обрабатывает `null`. Остальные команды `OwnerVerified` не меняются.

## nx-gs-adapter-api 0.127.0, nx-gs-adapter-core 0.55.0, nx-gs-gd-sync-core 0.17.0: Kafka-заголовки без `Nx-`

Адаптер шлёт и читает Kafka-заголовки без префикса `Nx-`. Три модуля поднимаются вместе.

- `Nx-Message-Type` теперь `Message-Type`, `Nx-Correlation-Id` — `Correlation-Id`.
- `Nx-Server-Id` и `Nx-Target-Server-Id` слились в один заголовок `Server-Id`: в каждой записи, которую публикует
  адаптер, это сервер-источник, во входящей команде — сервер-адресат. Команда без `Server-Id` или для другого сервера,
  как и раньше, отбрасывается.
- `NxHeaders.NX_SERVER_ID`, `NX_TARGET_SERVER_ID`, `NX_MESSAGE_TYPE` и `NX_CORRELATION_ID` удалены: используйте
  `NxHeaders.SERVER_ID`, `MESSAGE_TYPE` и `CORRELATION_ID`. Код хоста, который сам читает или пишет эти заголовки,
  переходит на новые константы.
- Платформа читает оба имени и шлёт оба, поэтому игровые серверы переходят на новый адаптер по одному.

## nx-gs-adapter-api 0.125.0, nx-gs-adapter-core 0.54.0: `APP_BAIT_LEVEL_MISMATCH`, `APP_NO_ROD`

Только добавления: хосту, который не отправляет ни одну из этих причин, ничего менять не нужно. Берите оба модуля
вместе: новые причины от `NxAppSessions.onActionEnded` принимает core.

- Новая причина завершения `LogoutReason.APP_BAIT_LEVEL_MISMATCH`: выбранная наживка ушла из руки, потому что уровень
  персонажа вышел из её диапазона. Стопка наживки при этом ещё в инвентаре; если стопки нет, причина остаётся
  `APP_OUT_OF_BAIT`.
- Новая причина завершения `LogoutReason.APP_NO_ROD`: удочка ушла из рук, её условия перестали выполняться или её
  больше нет.
- `APP_INTERRUPTED` больше не означает потерю снаряжения. Это игра остановила действие поставленного персонажа: его
  сдвинули со спота, игра закрыла лавку или действие не удалось возобновить. Лавка из приложения, которую закрыла
  игра, завершается с этой причиной. Хост на старом core до перезапуска отправляет `APP_INTERRUPTED` и для потери
  снаряжения.
- Core 0.54.0 принимает от хоста `APP_TIME_UP` для сессии без плана: лавки из приложения, у которой закончилось
  оплаченное оффлайн-время. Сессия с планом завершается собственным таймером движка, и для неё core `APP_TIME_UP`
  отклоняет. Старые core игнорируют `APP_TIME_UP` от хоста.
- Отправляйте новую причину только когда платформа её принимает: новая причина сначала появляется в адаптере, затем на
  платформе, затем в хосте.

## nx-gs-adapter-api 0.124.0, nx-gs-adapter-core 0.53.0, nx-gs-runtime-sync-core 0.6.0, nx-gs-db-migrations 0.6.0: результаты сессий, снимки предметов, старт runtime-синхронизации

**Ломающее изменение.** Берите все четыре модуля вместе. Хост
переходит на него в том релизе, который его берёт.

**Вызовите `NxAdapter.runtimeSync().hostStarted()`, иначе runtime-синхронизация ничего не отправит.** Вызов один, сразу
после публикации `ServerStartedEvent`, ушло событие или ждёт привязки канала событий. Таймера и запасного пути нет:
хост, который не вызвал метод, тиков не получит. `NxAppSessions.hostReady()` вызывается раньше него.

- `CharacterPresenceEvent.charId` теперь `characterId`, и в билдере, и на проводе.
- Все `charId` и `*CharId` в api теперь `characterId` и `*CharacterId` (`buyerCharId` стал `buyerCharacterId`,
  `targetCharId` стал `targetCharacterId`): команды, результаты, события и `RatingDbDto`. Меняются и билдер, и провод.
- `charName` и `targetCharName` теперь `characterName` и `targetCharacterName`, в `ChatMessageEvent` и
  `TelegramCharacterLinkCommand`. Меняются и билдер, и провод.
- `TransferCharToAccountCommand` теперь `TransferCharacterToAccountCommand`, `TelegramCharLinkCommand` теперь
  `TelegramCharacterLinkCommand`, вместе с классами `*Result`. Команды маршрутизируются по простому имени класса, поэтому
  меняется и `Nx-Message-Type`: зарегистрируйте обработчик на новый класс, отправитель старого имени получит
  `UNSUPPORTED_COMMAND`.
- `CharacterPresenceEvent` принимает `result` (`SessionResult`), только при `online = false`. Клиентская сессия задаёт его
  через билдер, app-сессия получает от движка. `activity` при `source = CLIENT` разрешён только как
  `OFFLINE_PRIVATE_STORE`, сессия нативного офлайн-магазина.
- `OfflineSessionHost.takeSessionResult(session)` — новый `default`-метод, отвечающий `null`. Переопределите его, чтобы
  передавать результаты. Движок вызывает его один раз после каждого `removeFromWorld`, включая откат старта и персонажа,
  которого не удалось разместить, так что recorder, хранимый по id сессии, можно отпустить здесь, кроме случая, когда конец гонится со штатной остановкой, уже сохранившей блок: такой конец вызов пропускает. Вызов идёт и при
  штатной остановке для каждой оставшейся открытой сессии.
- `OfflineSession.getCarriedResult()` содержит текущий блок после штатной остановки, в тех представлениях, что
  `placeInWorld` и `startAction` получают при восстановлении. Заполните им recorder. Пустой блок значит, что записывать
  было нечего; `null` — что блок потерян, и завершение придёт с `partial`.
- Результат больше `SessionResult.MAX_JSON_BYTES` отбрасывается, завершение уходит без него: до этого предела сворачивайте
  `uniques` в `items`.
- Новые значения: `LogoutReason.SOLD_OUT` и `APP_OVERWEIGHT` (второе принимает `onActionEnded`), отказы
  `NO_FISHING_EXPERTISE`, `BAIT_LEVEL_MISMATCH`, `INVENTORY_FULL`, `OVERWEIGHT`. `INVENTORY_FULL` и `OVERWEIGHT` несут свои
  числа в `CommandProblem.extensions` и в `AppSessionCheckResult`, где они задаются через билдер. `APP_INVENTORY_FULL`
  больше не покрывает вес.
- Формы предметов несут `ItemSnapshot` в `item` вместо отдельных полей, команды предметов используют `characterId`.
  Проверка покупки сравнивает `BuyLine.attributesForMatch()`: пустая карта считается `null`.
- В `ConnectContext` появился `runtimeSync()`: собирайте его билдером.
- Новый ключ `app.shutdown.result-millis-per-session` в `l2nx-app.properties` и миграция, добавляющая столбец в таблицу
  сессий адаптера; применяется при старте.

## nx-gs-adapter-api 0.123.0, nx-gs-adapter-core 0.52.0: словари чата как enum, настройки чата, доставка шёпота

**Ломает совместимость для Java-кода (на уровне исходников); строки на проводе не меняются.** Классы констант чата
стали enum с теми же именами на проводе, и три конструктора получили новый параметр. Хост переключается в релизе,
который берёт этот api: ни одно сообщение не меняет форму, поэтому платформа, читающая старые строки, читает новый хост
как раньше. С обновлением core чат с приложением по умолчанию выключен: хост, который публикует игровой чат и
обрабатывает `SendChatMessageCommand`, ставит `app.chat.enabled=true` в своём `l2nx-app.properties`, чтобы сохранить
текущее поведение.

Переименованные типы (без deprecated-копий):

| Было                                      | Стало                                     | Примечание                                                                                                                                       |
| ----------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `kafka.events.chat.WellKnownChatChannels` | `kafka.events.chat.model.ChatChannel`     | те же имена констант; `ChatChannel.unknownToken(rawType)` строит `UNKNOWN_<int>`, `ChatChannel.fromToken` читает токен (`null`, если неизвестен) |
| `kafka.events.chat.ChatMetadataKeys`      | `kafka.events.chat.model.ChatMetadataKey` | ключ в map — `key()` (`source`, `shadowed`, `rawType`, `serverWide`, `undelivered`), не `name()`                                                 |
| `kafka.commands.chat.ChatAudiences`       | `kafka.commands.chat.model.ChatAudience`  | те же имена констант                                                                                                                             |

`ChatMessageEvent.channel`, `SendChatMessageCommand.channel` и `.audience` остаются строками; их билдеры принимают и
enum. Код, который клал строковую константу в `metadata`, теперь пишет `ChatMetadataKey.X.key()`.

- **Причины отказа.** Новый `SendChatMessageRefusalReason`, пишется под ключом `SendChatMessageRefusal.REASON`
  (`"reason"`): `CHAT_FORBIDDEN` (`FORBIDDEN`), `NOT_IN_CLAN`, `NOT_IN_ALLIANCE`, `NOT_IN_PARTY` (`INVALID_STATE`),
  `TARGET_NOT_FOUND` (`NOT_FOUND`), `ITEM_NOT_OWNED` (`VALIDATION_FAILED`) и новые `CHAT_DISABLED`,
  `CHANNEL_DISABLED`, `TARGET_OFFLINE` (`INVALID_STATE`). Строки те же, что хосты уже отправляют: замените свои
  константы причин на `name()` этого enum.
- **Настройки чата.** Новые члены `AppRules`: `chatEnabled()`, `chatOnlineSendChannels()` и
  `chatOfflineSendChannels()`, и ключи `app.chat.enabled` (по умолчанию `false`), `app.chat.online-send-channels`
  (по умолчанию `CLAN,ALLIANCE,PARTY,WHISPER`) и `app.chat.offline-send-channels` (по умолчанию
  `CLAN,ALLIANCE,WHISPER`), см. [конфигурацию](/ru/adapter/configuration/#файл-настроек-приложения). С выключенным
  чатом хост не публикует игровой чат и отклоняет любую отправку от персонажа с `CHAT_DISABLED`; команда без
  `senderCharacterId` (объявление, строка от имени стаффа) — не чат с приложением и уходит как раньше. Отправка в канал
  вне списка для текущего состояния персонажа отклоняется с `CHANNEL_DISABLED`; список хост выбирает по тому, в игре ли
  персонаж в момент выполнения команды.
- У `AppSettings` появилось поле `chat` (`ChatSettings`), новый предпоследний параметр конструктора: код, который сам
  собирает `AppSettings`, передаёт `null` или `ChatSettings`.
- У `SendChatMessageCommand` появилось поле `offlineDelivery` (`Boolean`), **последний** параметр конструктора (после
  `initiator`). `false`: `WHISPER` адресату, который не в игре, отклоняется с `TARGET_OFFLINE`, ничего не публикуется;
  `null` (более старая платформа) читается как `true`.
- У `SendChatMessageResult` появилось поле `targetInGame` (`Boolean`), последний параметр конструктора. Заполняйте его
  на каждом `WHISPER`: `true`, когда пакет ушёл в игровой клиент адресата, `false`, когда адресат не в игре и сообщение
  ушло только в приложение; на других каналах оставляйте `null`. Платформа берёт доставку из него, а не из
  `recipients`.
- Новый `ChatMetadataKey.UNDELIVERED`: хост ставит `"true"` в `ChatMessageEvent` шёпота, который не дошёл ни до одного
  игрового клиента адресата (шёпот из игры на `Name*` или отправка из приложения адресату, который не в игре).

## nx-gs-adapter-api 0.122.0: слоты частного магазина покупки в runtime-синхронизации

**Ломает совместимость (на уровне исходников).** Канонический конструктор `CharacterRuntimeDto` получает новый
последний параметр `privateStoreBuySlots` (`Integer`): максимальное число строк, которое частный магазин покупки
персонажа может держать сейчас, независимо от `privateStoreSellSlots`. Провайдер считает его по тем же правилам, что и
лимит продажи, и передаёт `null`, если не сообщает его. Код, который сам собирает `CharacterRuntimeDto` (провайдеры,
тесты), добавляет аргумент.

## nx-gs-adapter-api 0.120.0, nx-gs-adapter-core 0.51.0, nx-gs-gd-sync-core 0.16.0, nx-gs-db-migrations 0.5.0: инициатор команды, проверки сессий, рыболовное снаряжение

**Ломает совместимость.** Обновите api, core и gd-sync вместе и переключите хост одним релизом.

- **Инициатор команды.** Каждая команда несёт обязательный `initiator` (`CommandInitiator`): кто её вызвал (`source`:
  `user` или имя отправившего сервиса платформы; `userId` задан ровно для пользователя; необязательные `label`,
  `email`, `ip`). У `NxCommand` есть `getInitiator()`, его принимают все конструкторы и билдеры команд. Core отклоняет
  команду без корректного инициатора с `VALIDATION_FAILED` до вызова вашего обработчика, а команде `OwnerVerified`
  нужен ещё источник `user` (с core 0.56.0 только привязанной к владельцу, см. выше), поэтому обработчик читает корректный инициатор и не перепроверяет его. Его `ip` уже прошёл
  `ClientIdentifiers`. Код, который сам собирает команды (тесты, утилиты), передаёт инициатор.
- **Удалены `masterAccountId` и `initiatorIp`** из `StartOfflineFishingCommand`, `StopOfflineFishingCommand`,
  `ReviveCharacterCommand` и команд старта частного магазина (`StartPrivateStoreCommand`), deprecated-копии нет.
  Мастер-аккаунт читайте из `initiator.getUserId()`, IP запроса из `initiator.getIp()` и передавайте их в
  `AppSessionStartRequest`, как раньше. `BanCommand.issuedBy` и `SendCaptchaCommand.issuedBy` остаются: это имя,
  которое запись показывает в игре, а не атрибуция.
- **Перенос пакета.** `AppSessionStartRequest`, `AppSessionStartOutcome`, `ClientLoginOutcome`, `OfflineSession` и
  `OfflineSessionPlacement` переехали из `app.l2nx.gs.adapter.api.spi.model` в
  `app.l2nx.gs.adapter.api.spi.model.session`. Замените импорты; больше в них ничего не изменилось.
- **Проверки сессий.** `NxAppSessions.check(characterId, spotPool, spotId)` отвечает `AppSessionCheckOutcome`
  (`ALLOWED`, `CHARACTER_BUSY` с открытой сессией, `SPOT_TAKEN`, `UNAVAILABLE`), ничего не записывая, не занимая спот и
  не вызывая `OfflineSessionHost`. Новая `CheckOfflineFishingCommand` (результат `AppSessionCheckResult`) спрашивает,
  стартовала бы рыбалка с этими входными данными сейчас: пройдите свои шаги старта до первого побочного эффекта и
  вызовите `check` там, где старт вызывает `start`. Отказ — успешная проверка (`OK`, `allowed = false`). Пока вы не
  зарегистрировали обработчик, адаптер отвечает на команду как на неподдерживаемую. Код, который сам реализует
  `NxAppSessions`, добавляет `check`.
- **Новые значения отказов.** `AlreadyActiveScope.IP` (ваш лимит по IP, считается по `initiator.ip`; отсутствующий IP
  ничего не ограничивает) и значения `AppSessionRefusalReason`
  `NO_FISHING_SHOT`, `INVALID_FISHING_SHOT` и `FISHING_SHOT_GRADE_MISMATCH` для нового необязательного
  `StartOfflineFishingCommand.fishingShotItemId`. Отказ `DAILY_LIMIT` теперь может нести `retryAt` — момент сброса
  суточного лимита; если ваша сборка этот момент не знает, не передавайте его.
- **`ActivityMetadataKey`** называет ключи `metadata` строки activity usage (`elapsed`, `remaining`, `rodItemId`,
  `baitItemId`, `fishingShotItemId`, `spotPool`, `spotId`); пишите `key()` вместо своих строк. Словарь остаётся
  открытым.
- **Снимок открытых сессий.** Core публикует `AppSessionsSnapshotEvent` (id всех открытых сессий приложения сервера)
  раз в 60 с и при старте модуля app-sessions и переотправляет завершение сессии, пока платформа его не подтвердит. На
  хосте поднимите `nx-gs-db-migrations` до 0.5.0 вместе с core: нужную колонку добавляют его changeset-ы.
- **Каталог рыболовного снаряжения.** Новые провайдеры игровых данных `FishingBaitProvider`, `FishingRodProvider` и
  `FishingShotProvider` (сущности `fishingbait`, `fishingrod`, `fishingshot`). Необязательны: сервер без рыбалки не
  регистрирует ни одного. Хост, который их реализует, регистрирует каждый в `META-INF/services` и возвращает `null`
  из `snapshot()`, пока его данные не загружены.
- **Пустой снимок игровых данных теперь удаляет.** Зарегистрированный провайдер, вернувший пустую коллекцию (или
  пустой `Optional` из `GearScoreRulesetProvider`), заставляет платформу удалить все строки этой сущности для сервера.
  Пока данные не загружены, возвращайте `null`, а не пустую коллекцию.

## nx-gs-adapter-api 0.119.0: `clanId` и `allianceId` в сообщениях чата

**Ломает только Java-код.** `ChatMetadataKeys.CLAN_ID` и `ChatMetadataKeys.ALLIANCE_ID` удалены, deprecated-копии нет.
У `ChatMessageEvent` появились поля `clanId` и `allianceId` (`Long`, nullable) на каждом канале; конструктор принимает
их двумя новыми последними параметрами, а у билдера есть `clanId(...)` и `allianceId(...)`.

- Хост, который писал id клана и альянса в `metadata` события, задаёт вместо этого два поля и перестаёт писать эти
  ключи: платформа больше не читает их из `metadata`.
- Поля хранят клан и альянс говорящего на момент реплики. Сообщение без законного отправителя несёт адресата: на `CLAN`
  его клан и альянс, на `ALLIANCE` только альянс. Нет клана или альянса: `null`.
- Код, который вызывает конструктор `ChatMessageEvent` напрямую, передаёт в новые параметры `null` либо id.

## nx-gs-adapter-api 0.119.0, nx-gs-adapter-core 0.50.0: возрождение мёртвого персонажа

Только добавления: хосту, который не обрабатывает новую команду, менять ничего не нужно. Пока обработчика нет,
платформа не предлагает возрождение для сервера (публикуемые настройки приложения не несут группы `revive`), а более
старый хост отвечает на команду как на любую неизвестную.

- Новые `ReviveCharacterCommand` / `ReviveCharacterResult`: поднимают мёртвого персонажа в точке возрождения (`TOWN`) при
  подключённом или уже закрытом клиенте. Хост, которому нужна функция, регистрирует для неё обработчик и отказывает
  кодом `ReviveRefusalReason`, когда возрождение невозможно.
- Новые члены `AppRules`: `reviveEnabled()`, `reviveTownMode()` и `reviveTownSpotPools()`, и ключи
  `app.revive.enabled` (по умолчанию `true`), `app.revive.town.mode` (по умолчанию `NATIVE`, либо `SPOT_POOL`) и
  `app.revive.town.spot-pool`, см. [конфигурацию](/ru/adapter/configuration/#файл-настроек-приложения). Файл сервера без
  них продолжает работать. У `AppSettings` появилось поле `revive`; публичный конструктор принимает его новым
  параметром, поэтому код, который сам собирает `AppSettings`, передаёт `null` или `ReviveSettings`.

## nx-gs-adapter-api 0.117.1, nx-gs-adapter-core 0.49.1: `LifeStoneGrade.JEWELRY`, `GameSettingsProvider`

**Ломает только Java-код.** Константа `ACCESSORY` в `LifeStoneGrade` теперь `JEWELRY` (слоты шеи, ушей и пальцев);
deprecated-копии нет. Хосту, который собирает данные life stone, достаточно заменить константу; грейд уходит по имени,
поэтому ещё не обновлённый хост продолжает слать `ACCESSORY` до пересборки.

Только добавления: необязательный `GameSettingsProvider` (см. [api](/ru/adapter/modules/nx-gs-adapter-api/))
публикует конфигурацию движка (лимиты заточки, лимиты атрибутов, плата за почту, плата за офлайн-лавку). Хост без него
работает как раньше и не публикует игровые настройки; хост, который его реализует, регистрирует его в
`META-INF/services` и возвращает `null` из `gameSettings(...)`, пока конфигурация не загружена. Две зарегистрированные
реализации роняют модуль.

## nx-gs-adapter-api 0.116.0, nx-gs-gd-sync-core 0.15.0: `StatModifier`, каталог аугментации

**Ломает только Java-код.** `SkillStatModifier` (пакет `app.l2nx.gs.adapter.api.kafka.sync.gd.skill.effect`) теперь
`StatModifier` в `app.l2nx.gs.adapter.api.kafka.sync.gd`: его используют и скиллы, и опции предметов. Поля, геттеры,
билдер и JSON не изменились, deprecated-копии нет. Хосту, который собирает данные скиллов, достаточно заменить импорт и
имя класса.

Только добавления: три новых провайдера игровых данных, `ItemOptionProvider`, `AugmentationTargetGroupProvider` и
`LifeStoneProvider` (сущности `itemoption`, `augmentationtargetgroup`, `lifestone`). Хост без них работает как раньше;
хост, который их реализует, регистрирует каждый в `META-INF/services`, как остальные провайдеры, и возвращает `null` из
`snapshot()`, пока его данные не загружены. Обновляйте `nx-gs-gd-sync-core` вместе с api: публикует их этот модуль.

## nx-gs-adapter-api 0.115.0, nx-gs-adapter-core 0.48.0: открытые сессии типа, `APP_INTERRUPTED`

Только добавления: хосту, который не использует ни одно из них, ничего менять не нужно.

- Новое `NxAppSessions.findOpen(ActivityType activity)`: все сессии этого типа, которые держит адаптер (идущие,
  ждущие восстановления после рестарта, старт в процессе, завершение, которое ещё записывается), по `startedAt`, затем
  по id. Читает только память, поэтому вызывать можно из любого потока; без работающего движка сессий отвечает пустым
  списком. Вызовите его прямо перед `hostReady()`, чтобы учесть сессии, ждущие восстановления, в своих лимитах на
  аккаунт и на устройство и исключить их споты (`OfflineSession.getSpotPool()`, `getSpotId()`) из выбора свободного
  спота.
- Новая причина завершения `LogoutReason.APP_INTERRUPTED`, её принимает `NxAppSessions.onActionEnded`: игра остановила
  действие поставленного персонажа (его телепортировали, пропал инструмент или расходник, без которого действие не
  идёт, действие не удалось перезапустить). Используйте её вместо `KICKED` (кик стаффом) и `APP_STOPPED` (остановка
  игроком). Отправляйте её только когда платформа её принимает: новая причина сначала появляется в
  адаптере, затем на платформе, затем в хосте.

## nx-gs-adapter-api 0.114.0, nx-gs-adapter-core 0.47.0: титул по умолчанию у поставленного персонажа

У `app.phantom.title.text` теперь значение по умолчанию `l2nx.app`, а не «без титула». Если ключа в файле сервера нет,
над персонажами, которых приложение поставило в мир, виден `l2nx.app`. Чтобы оставить персонажу его собственный титул,
задайте пустое значение (`app.phantom.title.text=`). Хостам код менять не нужно.

## nx-gs-adapter-api 0.112.0, nx-gs-adapter-core 0.46.0, nx-gs-db-migrations 0.4.0: кулдаун старта частного магазина

**Что изменилось.** Частный магазин из приложения больше нельзя сразу перезапустить, чтобы сбить цены: новый старт
персонажа ждёт несколько минут после фактического старта предыдущего магазина этого персонажа из приложения. Адаптер
несёт правило и данные, соблюдает его хост.

- Новый ключ `app.private-store.start-cooldown-minutes` в `l2nx-app.properties` (по умолчанию `5`, `0` отключает
  правило, `0`-`1440`; см. [конфигурацию](/ru/adapter/configuration/#файл-настроек-приложения)) и его типизированное
  значение `AppRules.privateStoreStartCooldownMinutes()`.
- Новый `NxAppSessions.findLastStartedByCharacter(int characterId, ActivityType activity)`: сессия персонажа этого
  типа с самым поздним фактическим стартом, открытая или закрытая. Правила те же, что у чтения по мастер-аккаунту:
  старты, которые на деле не состоялись, не считаются.
- Переименование: `NxAppSessions.findLastStarted(UUID, ActivityType)` теперь называется
  `findLastStartedByMasterAccount(UUID, ActivityType)`; устаревшая копия не сохраняется.
- Оба чтения завершают future исключением при ошибке базы, а также пока движок сессий адаптера не работает (ещё
  загружается, выключен или не запущен). До этого релиза чтение по мастер-аккаунту в таком случае отвечало пустым
  `Optional`.
- Новый код отказа `PrivateStoreReason.COOLDOWN` (`INVALID_STATE`, с `retryAt`).
- Снимок настроек `AppSettings`: новое поле `privateStoreStartCooldownMinutes`, а `startCooldownMinutes`
  переименовано в `fishingStartCooldownMinutes` (геттер и метод builder тоже). Конструктор принимает новое поле,
  поэтому код, собирающий `AppSettings` (в том числе тесты), пользуется builder.
- Новый changeset `0010` в `nx-gs-db-migrations`: индекс таблицы сессий адаптера для чтения по персонажу. Адаптер
  применяет его при старте, как и прежние changeset.

**Что делать.**

1. В каждом старте частного магазина из приложения (продажа, пакетная продажа, покупка), если
   `NxAppRules.current().privateStoreStartCooldownMinutes()` больше `0`, прочитайте
   `findLastStartedByCharacter(characterId, ActivityType.OFFLINE_PRIVATE_STORE)` и отклоните старт с `COOLDOWN` и
   `retryAt` = его `startedAt` плюс кулдаун, пока этот момент не наступил. Ждите future в своём потоке команды,
   никогда не в IO-пуле адаптера.
2. Ошибка чтения отклоняет старт как временно недоступный, а не как «предыдущего магазина нет».
3. Никогда не применяйте кулдаун к остановке: закрыть магазин можно всегда.
4. Переименуйте вызовы `findLastStarted(masterAccountId, activity)` в `findLastStartedByMasterAccount`, а обращения к
   `startCooldownMinutes` у `AppSettings` в `fishingStartCooldownMinutes`.
5. Поднимите `nx-gs-db-migrator-liquibase5` до 0.2.2: он приносит `nx-gs-db-migrations` 0.4.0 (changeset 0010).

## nx-gs-adapter-api 0.111.0, nx-gs-adapter-core 0.45.0: файл настроек приложения

**Что изменилось.** Настройки приложения сервера теперь принадлежат адаптеру: файл `l2nx-app.properties` (см.
[конфигурацию](/ru/adapter/configuration/#файл-настроек-приложения)), проверяется целиком и перечитывается без
перезапуска. Хост больше не поставляет и не публикует настройки. Хост, который реализует `OfflineSessionHost` или
вызывает `NxAppSessions`, должен адаптироваться в том же релизе, что поднимает api и core:

- `OfflineSessionHost.settings()` удалён; удалите реализацию.
- `OfflineSessionSettings` удалён. Его значения теперь ключи файла: порог возврата, срок хранения, размер пачки
  восстановления и пауза.
- `NxAppSessions.publishSettings` удалён: настройки публикует сам адаптер. Перестаньте его вызывать и уберите код
  хоста, собиравший `AppSettings`.
- У `OfflineSession` новое nullable-поле `returnThresholdMs`, фиксируемое при старте сессии; флаг `returnToOrigin` в
  `removeFromWorld` считается по нему.
- Новое: `NxAppSessions.findOpenByMasterAccount` и `findLastStarted`, а также `NxAppRules` (`NxAdapter.appRules()`,
  `ConnectContext.appRules()`, `CommandContext.appRules()`) для типизированных правил.

**Что делать.**

1. Удалите `settings()` из своего `OfflineSessionHost` и вызовы `publishSettings`.
2. Создайте `l2nx-app.properties` рядом с `l2nx.properties`, взяв за основу
   [эталонный файл](https://github.com/l2nx/nx-gs-adapter/blob/master/l2nx-app.properties), и перенесите в него прежние
   значения настроек. Все типы сессий по умолчанию выключены: включите те, что предлагает сервер.
3. Читайте правила (кулдауны, длительности, окна, пул точек) из `NxAppRules.current()` на каждой проверке, а не из
   собственной конфигурации.
4. Если вы сами создаёте `OfflineSession` (в том числе в тестах), передавайте новый `returnThresholdMs`.

Изменения схемы (nullable-колонка и индекс в таблице сессий адаптера) применяет мигратор адаптера при старте.

## nx-gs-adapter-api 0.110.0: контракт частных магазинов

**Что изменилось.** Команды и события частных магазинов переработаны. Хост, который обрабатывает команды
`StartPrivateStore*`, отказывает в открытии магазина или покупке либо читает события покупки, должен адаптироваться в
том же релизе, который обновляет api:

- Новая команда `StartPrivateStoreBuyCommand` открывает магазин скупки; её строки — `WantedLine`
  (`itemTemplateId`, `count`, `priceAdena`). `StartPrivateStoreSellCommand` и `StartPrivateStorePackageSellCommand`
  теперь наследуют новый `StartPrivateStoreSellingCommand`, в котором `getLines()` и `getSellerFeePercent()`; в общей
  базе `StartPrivateStoreCommand` их больше нет.
- У `DroppedLine` появился обязательный `lineIndex` (индекс с нуля в `lines` команды), а `itemId` стал nullable.
- `PrivateStoreFees`, `MAX_FEE_PERCENT` и `BuyFromPrivateStoreCommand.MAX_LINES` удалены: лимиты определяет
  платформа. Процент комиссии проверяется только на неотрицательность (комиссия продавца ещё и не более 100);
  слишком большую покупку отклоняйте с `TOO_MANY_LINES`.
- Классы-константы `WellKnown*` частных магазинов заменены enum-ами `PrivateStoreReason`, `DroppedLineReason` и
  `PrivateStoreMetadataKey`. `SellerFee` теперь `PrivateStoreFee`, а `PrivateStoreMetadata` читает комиссию продавца
  и покупателя из metadata события покупки.
- Метаданные покупки `source` теперь имя `SessionSource`: `CLIENT` или `APP` (раньше `in_game` или `remote`).
- Новые мягкие парсеры возвращают `null` для неизвестного токена: `SessionSource.fromToken` и `fromToken` новых
  enum-ов.

**Что делать.**

1. Замените удалённые константы и классы на перечисленные enum-ы и типы; `lines` команды продажи берите из
   `StartPrivateStoreSellingCommand`.
2. Заполняйте `lineIndex` в каждом сообщаемом `DroppedLine`.
3. Отправляйте `CLIENT` или `APP` в `source` покупки и читайте его через `SessionSource.fromToken`.
4. Обработайте `StartPrivateStoreBuyCommand`, чтобы поддержать магазины скупки.

## nx-gs-adapter-core 0.40.0: миграции схемы адаптера

**Что изменилось.** Адаптер теперь сам создаёт и обновляет свои таблицы `l2nx_*` в игровой базе до старта любого
модуля. Игровой сервер без мигратора схемы в classpath переходит в `FAILED` при старте.

**Что делать** на игровом сервере (логин-сервера это не касается):

1. Запускайте сервер на Java 17 или новее.
2. Добавьте [`nx-gs-db-migrator-liquibase5`](/ru/adapter/modules/nx-gs-db-migrator-liquibase5/) и
   `org.liquibase:liquibase-core` 5.x в runtime classpath — в том же релизе, который обновляет core.
3. Убедитесь, что зарегистрирован ровно один `JdbcConnectionSource` и что у его пользователя базы есть права на
   запись и DDL для таблиц `l2nx_*` и `CREATE` в схеме.
4. Уберите DDL таблиц `l2nx_*` из кода хоста, если он там был: теперь ими владеет адаптер. Существующая таблица
   `l2nx_command_receipts` принимается как есть, вместе с данными.
5. Если хост читает таблицы `l2nx_*` при своей загрузке до `NxAdapter.start()`, сначала вызовите
   `NxAdapter.migrateSchema()`.
