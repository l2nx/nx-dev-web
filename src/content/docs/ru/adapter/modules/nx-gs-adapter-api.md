---
title: nx-gs-adapter-api
description: Контракты и SPI, общие для хоста, модулей адаптера и платформы.
sidebar:
  order: 2
---

Контракты адаптера: данные, которые он отправляет на платформу, и интерфейсы сервис-провайдеров (SPI), которые
реализуют хост и модули. Хост компилирует свою интеграцию против этого артефакта.

## Координаты

```text
app.l2nx:nx-gs-adapter-api
```

Java 8. Тег релиза `api/vX.Y.Z`. Версии — на
[maven-oss](https://artifacts.l2nx.online/service/rest/repository/browse/maven-oss/app/l2nx/nx-gs-adapter-api/).

## Когда нужен хосту

Всегда: приходит транзитивно с [`nx-gs-adapter-core`](/ru/adapter/modules/nx-gs-adapter-core/). Держите его на той
версии, которую объявляет core.

## Что реализует хост

Каждый провайдер регистрируется в `META-INF/services/<имя интерфейса>` и находится через `ServiceLoader`.
Интерфейсы лежат в `app.l2nx.gs.adapter.api.spi.provider`.

| Провайдер                        | Кто читает                                                                                               | Обязателен                          |
| -------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `JdbcConnectionSource`           | core, [db-sync](/ru/adapter/modules/nx-gs-db-sync-core/)                                                 | ровно один на игровом сервере       |
| `SchemaMigrator`                 | core; поставляется в [`nx-gs-db-migrator-liquibase5`](/ru/adapter/modules/nx-gs-db-migrator-liquibase5/) | ровно один на игровом сервере       |
| `DbSchemaProvider`               | [db-sync](/ru/adapter/modules/nx-gs-db-sync-core/)                                                       | с db-sync                           |
| `RuntimeStateProvider`           | [runtime-sync](/ru/adapter/modules/nx-gs-runtime-sync-core/)                                             | с runtime-sync                      |
| Провайдеры игровых данных (ниже) | [gd-sync](/ru/adapter/modules/nx-gs-gd-sync-core/)                                                       | по одному на каждый каталог сервера |
| `GameDataReadinessProvider`      | [gd-sync](/ru/adapter/modules/nx-gs-gd-sync-core/)                                                       | нет                                 |
| `OfflineSessionHost`             | core (app sessions)                                                                                      | нет                                 |
| `GameSettingsProvider`           | core (синхронизация настроек)                                                                            | нет                                 |

Провайдеры игровых данных: `ItemTemplateProvider`, `NpcTemplateProvider`, `SkillProvider`, `RecipeTemplateProvider`,
`ArmorSetTemplateProvider`, `SoulCrystalProvider`, `ExperienceLevelProvider`, `ClassTemplateProvider`,
`InstanceTemplateProvider`, `GearScoreRulesetProvider`, `ItemOptionProvider`, `AugmentationTargetGroupProvider`,
`LifeStoneProvider`, `FishingBaitProvider`, `FishingRodProvider`, `FishingShotProvider`, `LocationProvider`,
`EnchantScrollProvider`, `EnchantSupportItemProvider`, `AttributeStoneProvider`, `ShopProvider`.

Пока данные не загружены, провайдер возвращает `null` из `snapshot()`. Пустая коллекция (пустой `Optional` у
`GearScoreRulesetProvider`) значит, что каталог пуст, и платформа удаляет все строки этой сущности для сервера.

`ItemTemplateProvider` отдаёт две цены предмета. `referencePrice` — базовая цена шаблона. `npcSellPrice` — сколько
адены NPC-торговец платит за одну единицу, когда игрок её продаёт, с уже применённым модификатором цены продажи
сервера; `null`, если торговцы этот предмет не покупают. Обе цены хост заполняет в своих шаблонах.

Он же говорит, что игрок может сделать с предметом из приложения: `equippable` и `usable`, см.
[Надеть и использовать предмет](#надеть-и-использовать-предмет). `null` значит, что хост не знает, и приложение
ничего не предлагает.

Три провайдера рыбалки описывают снаряжение, которое принимает сервер: каждый предмет, который он берёт как
наживку, удочку или рыболовный заряд, с шансом, временем рыбалки и грейдом, которые его рыбалка использует для этого
предмета. Сервер без рыбалки не регистрирует ни одного.

Три провайдера аугментации описывают каталог, из которого сервер роллит: все опции предметов, загруженные движком
(у опций аугментации и заточки одно пространство id), группы шаблонов предметов с одинаковым роллом и каждый life
stone с группами, которые он принимает, и вероятностью каждой опции по слотам. Эти вероятности сервер считает своим же
кодом ролла; платформа хранит их как есть. Тот же реестр камней жизни даёт шаблону предмета подтип:
`ItemTemplate.etcItemType` предмета из реестра — `LIFE_STONE` (`etcItemType()` его записи).

Два провайдера заточки описывают реестр заточки сервера: каждый предмет, который движок принимает в окне заточки как
свиток заточки или предмет поддержки заточки, с типом предмета и грейдом, которые он точит, и уровнями заточки, которые
он принимает. Тот же реестр задаёт шаблону предмета подтип заточки: `ItemTemplate.etcItemType` предмета из реестра —
это `etcItemType()` его записи, а материал заточки вне реестра отправляется как `SCROLL` или `NONE`.

`GameSettingsProvider` отдаёт конфигурацию движка в том виде, в каком движок её применяет (пределы заточки, лимиты
атрибутов, сборы и лимиты почты, сбор офлайн-режима частного магазина, лимиты рыбалки), чтобы платформа знала правила сервера.
Адаптер вызывает его из своих IO-потоков при подключении и раз в 5 минут; провайдер собирает снимок из текущей
конфигурации при каждом вызове, поэтому перечитанная конфигурация попадает на платформу в пределах одного периода.
`null` значит, что хост ещё не готов; исключение пишется в лог один раз на серию сбоев, и вызов повторяется в
следующем периоде.

Модули реализуют `app.l2nx.gs.adapter.api.spi.AdapterModule` (публичный класс с публичным конструктором без
аргументов). При подключении модуль получает `ConnectContext` с возможностями адаптера: события, команды, триггеры
синхронизации, игровые данные и IO-пул. Хост, который публикует события или обрабатывает команды платформы, делает
это из своего `AdapterModule`. Модуль, бросивший исключение, переходит в `FAILED`; остальные модули продолжают
работать.

Обработчик команды привязывается к простому имени класса команды, один раз за подключение: регистрация уже занятого
имени (тот же класс ещё раз или другой класс с тем же простым именем) бросает `IllegalStateException`, и
регистрирующий модуль переходит в `FAILED`. Собственные классы команд хоста несут в простом имени префикс, свой для
хоста, чтобы никогда не занять имя команды платформы — ни нынешней, ни будущей.

## Сессии приложения и настройки приложения

`OfflineSessionHost` несёт только игровую сторону сессии приложения (поставить, восстановить и убрать персонажа).
Правила приходят из [файла настроек приложения](/ru/adapter/configuration/#файл-настроек-приложения) через
`NxAppRules`: его `current()` возвращает неизменяемый снимок `AppRules`; `ConnectContext.appRules()` и
`CommandContext.appRules()` дают тот же экземпляр. `AppRules` сгруппирован как ключи: `appSession()` (общие правила
сессий и группы `fishing()`, `trade()`, `phantom()`, `restore()`, `shutdown()`, `history()`), `character()`
(`revive()`, `classChange()`, `itemEnchant()`), `chat()` и `mail()` (`sendFee()`, `acceptFee()`); хост проверяет группу того, что запускает, например
`appSession().fishing().enabled()`. `NxAppSessions` даёт хосту три чтения для правил старта: открытые
сессии пользователя (`findOpenByUser`, в памяти) для проверки «одна сессия на аккаунт», последнюю начатую
сессию пользователя (`findLastStartedByUser`, чтение из базы) для кулдауна старта рыбалки и последнюю
начатую сессию персонажа (`findLastStartedByCharacter`, чтение из базы) только для кулдауна старта частного магазина.
Неудачное чтение из базы завершает свой future исключением; хост отклоняет старт как временно недоступный.
`findOpen` (в памяти) перечисляет все открытые сессии типа, включая ждущие восстановления: хост вызывает его прямо
перед `hostReady()`, чтобы зарезервировать их лимиты и споты. Каждая `OfflineSession` несёт `returnThresholdMs`, с
которым начата. Типы сессий лежат в `app.l2nx.gs.adapter.api.spi.model.session`.

Результат сессии передаётся пронумерованными блоками. Пока сессия идёт, хост отрезает свой recorder каждые
`NxAdapter.sessionResultCheckpointInterval()` (ключ `l2nx.session.result.checkpoint-interval-seconds`) и всякий раз,
когда меняется `ActivityType.primaryOf` от активностей, которые ведёт персонаж; каждый блок, в котором что-то записано,
уходит как `SessionResultCheckpointEvent` (`sequence` с 1). Событие завершения несёт последний блок с `resultSequence` и
`resultActivity`, с пустыми секциями, если с последнего отреза ничего не накопилось: `result = null` означает, что
результат неизвестен. Клиентские сессии хост режет сам; для сессии приложения движок вызывает
`OfflineSessionHost.cutSessionResult` по интервалу (по умолчанию отвечает `null`: тогда checkpoints нет, и завершение
несёт всю сессию). `OfflineSessionHost.takeSessionResult` отдаёт движку последний блок — то, что накопилось с последнего
отреза, — для события завершения. Вызывается один раз после каждого `removeFromWorld` и при штатной остановке для
оставшейся открытой сессии; по умолчанию отвечает `null`. Восстановление возвращает сохранённый блок как
`OfflineSession.getCarriedResult()`. Опыт, который не объясняет ни один `ExperienceSource`, идёт в
`SessionResultExperience` с `source = null` и сырым токеном в `process`. `NxRuntimeSync`
(`ConnectContext.runtimeSync()`, `NxAdapter.runtimeSync()`) — шлюз старта runtime-синхронизации: хост вызывает
`hostStarted()`, когда его старт опубликован.

`NxAppSessions.check(characterId, spotPool, spotId)` — режим проверки старта: он выполняет собственные проверки
старта адаптера (одна открытая сессия на персонажа, свободный спот) и отвечает `AppSessionCheckOutcome` (`ALLOWED`,
`CHARACTER_BUSY` с открытой сессией, `SPOT_TAKEN`, `UNAVAILABLE`), ничего не записывая, не занимая спот и не вызывая
`OfflineSessionHost`. На нём стоят команды проверки (`CheckOfflineFishingCommand`): хост проходит свои шаги старта до
первого побочного эффекта и вызывает `check` там, где старт вызывает `start`, поэтому проверка и старт никогда не
отвечают по-разному. `AppSessionCheckResult` команды может нести текущую строку использования активности (`usage`)
персонажа — и при разрешённой, и при отказной проверке, если хост нашёл персонажа. Отказ `ALREADY_ACTIVE` старта или
проверки может назвать персонажа, который занимает слот (`blockedByCharacterId`, любой scope кроме `CHARACTER`).

Каждая команда несёт `initiator` (`CommandInitiator`): кто её вызвал — пользователь платформы, необязательные метка,
email и IP запроса. Core проверяет его до вызова обработчика; правила хоста читают пользователя из
`initiator.getUserId()`, а IP запроса из `initiator.getIp()`. Команде `OwnerVerified`, которая действует от имени персонажа игрока
(`ownerScoped()`, по умолчанию `true`), нужен инициатор `user`; `SendChatMessageCommand` привязана к владельцу только
при заданном `senderCharacterId`, поэтому объявление может прийти от сервиса платформы с `getUserId() == null`.

## Возрождение мёртвого персонажа

`ReviveCharacterCommand` просит хост поднять мёртвого персонажа в точке возрождения (сейчас `TOWN`, игровое «В
деревню»), при ещё подключённом или уже закрытом клиенте; с `disconnectClient` подключённый клиент закрывается, а
персонаж остаётся вне игры в точке возрождения. Хост регистрирует обработчик, как для любой другой команды, и отвечает
`ReviveCharacterResult` (точка возрождения, где стоит персонаж, закрыт ли клиент) или отказом, причина которого —
`ReviveRefusalReason`. Повтор с тем же `idempotencyKey` отвечает записанным результатом. Настройки приходят из
`AppRules.character().revive()`: `enabled()`, `townMode()` (`ReviveTownMode.NATIVE` или `SPOT_POOL`) и
`townSpotPools()`; ключи `app.character.revive.*` см. в [конфигурации](/ru/adapter/configuration/#файл-настроек-приложения).

## Телепорт персонажа

`TeleportCharacterCommand` просит хост переместить персонажа, находящегося в мире, в точку назначения так, как это делает
игра, когда игрок выполняет то же действие в клиенте. Точка назначения — `TeleportDestination`: `type` и поля этого
типа. Сейчас единственный тип — `BOOKMARK`, точка, сохранённая игроком в игре («Мои телепорты»), её задаёт
`bookmarkId`. `type` — открытый словарь (`TeleportDestinationType`) и передаётся строкой, поэтому хост, не знающий более
нового типа, отказывает с `DESTINATION_UNSUPPORTED`. Хост применяет собственные условия и стоимость игры и отвечает
`TeleportCharacterResult` (`x`, `y`, `z`, где стоит персонаж), когда персонаж прибыл, а не в начале каста; отказ несёт
`TeleportRefusalReason` (закрытый словарь). Хост без телепорта отвечает `UNSUPPORTED_COMMAND`.

`CancelTeleportCommand` прерывает телепорт, который ещё кастуется: ожидающий телепорт отвечает `CAST_CANCELLED`, а отмена
отвечает `CancelTeleportResult` с `cancelled = true`. Если прерывать нечего, она отвечает `cancelled = false`, и это
успех. Хост держит не больше одного ожидающего телепорта на персонажа.

С командами связаны два потока данных. Хост публикует сохранённые точки персонажа как `TeleportBookmarksDbDto`
(сущность `teleportbookmarks` в топике db-синхронизации персонажа): полный список `TeleportBookmarkDbDto` (`id`, `x`,
`y`, `z`, необязательные `name`, `icon`, `tag`) и `max` — сколько точек персонаж может сохранить; при каждом изменении
список заменяется целиком. Хост, который предлагает телепорт, публикует эту сущность: по её наличию платформа узнаёт,
что сервер его поддерживает. Пока персонаж кастует, строка runtime `CharacterRuntimeDto` несёт `cast` (`CharacterCast`:
`skillId`, `skillLevel`, `startedAt`, `endsAt`); если каста нет, значение `null`.

## Автоохота

Состояние автоохоты персонажа — сущность db-синхронизации `autohunt` в топике персонажа: `AutoHuntDbDto` с `active`,
настройками `AutoHuntSettings` и необязательным `zoneCenter`; при каждом изменении заменяется целиком. Настройки
называют понятия, а не переключатели одного клиента: `targetMode`, `rangePreset` и `respectfulHunting` обязательны,
остальные понятия nullable, и `null` означает, что такой настройки на сервере нет (а не что она выключена). Словари
`AutoHuntTargetMode`, `AutoHuntRangePreset` и `AutoHuntAoeMode` закрытые.

`StartAutoHuntCommand`, `StopAutoHuntCommand` и `UpdateAutoHuntSettingsCommand` действуют на персонажа в мире так же, как
собственный клиент игры. Start использует настройки, сохранённые у персонажа; Update несёт полные настройки и заменяет
их. Start и Update отвечают `AutoHuntResult` с состоянием, которое подтвердила игра, после того как она его подтвердила;
Stop отвечает `StopAutoHuntResult`, с `stopped = false`, если ничего не шло, и это успех. Отказ несёт
`AutoHuntRefusalReason` под `AutoHuntRefusal.REASON` (`AutoHuntRefusal.FIELD` называет настройку при
`SETTING_UNSUPPORTED` и `SETTING_OUT_OF_RANGE`). Хост без автоохоты отвечает `UNSUPPORTED_COMMAND`.

## Смена активного класса

`ChangeCharacterClassCommand` просит хост переключить активный класс персонажа вне игры на другой его класс (основной
или сабкласс), названный `CharacterClassRef` (токен класса и тир) в `clazz`. Хост загружает персонажа, не ставя его в мир, выполняет
собственную смену класса движка, сохраняет персонажа и отвечает `ChangeCharacterClassResult` (`previousClass`
и `clazz`, оба `CharacterClassRef`, и `level` нового класса) или отказом, причина которого — `ClassChangeRefusalReason`; персонаж в игре или в
сессии приложения получает отказ `CHARACTER_ONLINE`. Повтор с тем же `idempotencyKey` отвечает записанным
результатом. Настройка — `AppRules.character().classChange().enabled()` (ключ `app.character.class-change.enabled`,
по умолчанию выключен).

## Заточка предмета

`EnchantItemCommand` просит хост сделать одну попытку заточки предмета персонажа свитком заточки и, по желанию,
улучшающим камнем. Команда выполняется для персонажа в игре, чей клиент говорит на протоколе 557, и для персонажа вне
игры: его хост загружает на одну команду, не помещая в мир. Команда называет предмет (`itemId`, `itemTemplateId`,
`expectedEnchantLevel`), свиток (`scrollItemId`, `scrollItemTemplateId`) и, парой, улучшающий камень. Хост проигрывает
пакеты самого клиента в обработчики пакетов самой игры (какие пакеты слать и как читать ответы, знает
`EnchantItemScenario` из `l2-protocol-game-p557-mapper`), поэтому проверки, списания и бросок делает игра, а команда их
не повторяет. Ответ — `EnchantItemResult`: `success`, при неудаче `failureOutcome` (`EnchantFailureOutcome`: `DESTROY`,
`RESET`, `DECREASE`, `RETAIN`), `previousEnchantLevel` и новый `enchantLevel` (`null`, если предмета больше нет),
полученные `received` (`ReceivedItem`, например кристаллы) и изменённые строки в `items` и `deletedItemIds`, чтобы
платформа сразу показала предмет. Предмет, не совпадающий с названным в команде, отклоняется как `ITEM_CHANGED`. Отказ
значит, что ничего не потрачено: после отказа игры сверьте материалы и, если какого-то не хватает, отвечайте
`OUTCOME_UNKNOWN`. Повтор с тем же `idempotencyKey` отвечает записанным результатом. После падения и любого другого
конца без известного исхода ответ — `OUTCOME_UNKNOWN`: оставьте receipt открытым и никогда не выполняйте команду снова.
Команда несёт `ownerVerified` (`OwnerVerified`): `true` открывает привязку предмета к устройству для пакетов команды,
без него обработчик игры отказывает в предмете, и ответ — `ITEM_LOCKED`.

`CheckEnchantItemCommand` отвечает для персонажа в тех же двух случаях, какие предметы выбранный свиток может заточить
сейчас:
`CheckEnchantItemResult` содержит `scrollType` (`EnchantScrollType`: `REGULAR`, `BLESSED`, `SAFE`, `CURSED`), `failureOutcome` и
`targets` (`EnchantTarget`: `itemId`, `itemTemplateId`, `enchantLevel`, `successChancePercent`, который применил бы
движок без улучшающего камня, и `supportOptions`: все стеки улучшающих камней персонажа, подходящие этой цели с этим
свитком, каждый со своим шансом, `EnchantSupportOption`). `scrollType`, `failureOutcome`, шансы и `supportOptions` равны
`null`, если хост не раскрывает их до попытки; пустой `supportOptions` — ни один камень не подходит.

Отказ несёт `EnchantItemRefusalReason` под `EnchantItemRefusal.REASON`. Персонаж в игре с клиентом другого протокола
получает `CHARACTER_ONLINE` (headless-хост отвечает `NO_HEADLESS_SESSION`, если у персонажа нет headless-сессии).
`CHARACTER_BUSY` — персонаж торгует (лавка или обмен, в игре или офлайн) или рыбачит (в игре или в сессии приложения),
его держит другая команда, идёт собственная заточка игрока или лимит пакетов игры отбросил пакет команды; ничего не
потрачено. Настройка —
`AppRules.character().itemEnchant().enabled()` (ключ `app.character.item-enchant.enabled`, по умолчанию выключен;
`FEATURE_DISABLED`). Хост без заточки отвечает `UNSUPPORTED_COMMAND`.

### Комиссия за команды из приложения

Сервер может брать предмет за действие из приложения: `AppRules.character().itemEnchant().attemptFee()` — за каждую
попытку заточки, `AppRules.character().itemAttribute().attemptFee()` — за каждую попытку вставки атрибута, `AppRules.character().itemAugmentation().rollFee()` — за каждый ролл аугментации, `AppRules.mail().sendFee()` — за каждое письмо, которое отправляет `SendPlayerMailCommand`,
`AppRules.mail().acceptFee()` — за каждый `AcceptMailCommand`. Каждая комиссия — `FeeRules`: `enabled()`,
`itemTemplateId()` и `itemTemplateCount()`, оба заданы, когда комиссия включена (ключи `<префикс>-fee.*` в
[файле настроек приложения](/ru/adapter/configuration/#файл-настроек-приложения), по умолчанию выключены). Хост берёт комиссию
внутри команды, в одной единице работы с действием и его receipt, поэтому повтор или падение никогда не
списывают дважды, а отклонённая команда ничего не берёт. Заточка, вставка атрибута и ролл аугментации идут пакетами клиента, поэтому их
комиссия проверяется до записи receipt, а берётся после исхода, за сделанные попытки; отказ и исход, который игра
оставила неизвестным, не стоят ничего. Проверяйте комиссию вместе с тем, что команда сама берёт из
того же предмета (свиток заточки, вложенная адена, наложенный платёж), и отказывайте с `INSUFFICIENT_FEE` до того,
как что-то взято, с extension `appFee` (комиссия, которую запросила команда, объект `Fee`; ключ — константа
`EnchantItemRefusal`, `EnchantItemAttributeRefusal`, `ItemAugmentationRefusal` и `MailRefusal`); попытка заточки и ролл аугментации платят при любом исходе. Адаптер не знает шаблонов предметов, поэтому предмет комиссии проверяет хост: неизвестный ему предмет или предмет,
который не складывается в стопку, — ошибка конфигурации. Пишите её в лог один раз на версию правил и отказывайте в
команде, которая берёт комиссию, с `FEATURE_DISABLED`; никогда не выполняйте её без комиссии.
Комиссия — только приложения: действия игрового клиента и системная почта (`SendMailCommand`) её не платят, а
нативная плата игры за почту в адене (не комиссия приложения) остаётся как есть. Снимок настроек несёт остальные комиссии как `FeeSettings`
(`character.itemEnchant.attemptFee`, `character.itemAttribute.attemptFee`, `character.itemAugmentation.rollFee`, `mail.sendFee`, `mail.acceptFee`), поэтому приложение показывает цену до
действия игрока.

Любая комиссия, которую команда берёт, требует или принимает, передаётся одним типом `Fee` (`domain.fee`:
`itemTemplateId` и `itemTemplateCount`, оба положительные; нулевая комиссия — `null`, а не `Fee` с количеством `0`) под
фиксированными именами. `appFee` — собственная комиссия приложения, `gameFee` — плата, которую игра берёт по своим
правилам (почтовый сбор, плата за получение в мирной зоне, цена ролла аугментации), `<роль>AppFee` — комиссия другой стороны в той же команде
(`buyerAppFee`, `sellerAppFee` приватного магазина); процентное правило — `buyerAppFeePercent` / `sellerAppFeePercent` в
командах старта магазина и сделок. Результат сообщает комиссию, реально взятую за все попытки команды, и `null`, если
ничего не взято (`SendPlayerMailResult` и `AcceptMailResult` несут `gameFee` и `appFee`, `EnchantItemResult` и
`EnchantItemAttributeResult` — `appFee`, `RollItemAugmentationResult` — `appFee` и `gameFee`, результаты приватного магазина — `buyerAppFee` и `sellerAppFee`). Согласие
игрока на плату за получение — `AcceptMailCommand.acceptedGameFee`, на цену ролла —
`RollItemAugmentationCommand.acceptedGameFee`. Отказ кладёт требуемый `Fee` в extensions под тем же именем: `appFee` с
`INSUFFICIENT_FEE`, `gameFee` с `GAME_FEE_REQUIRED`. Метаданные комиссии события покупки в
приватном магазине читаются через `PrivateStoreMetadata.sellerAppFee` / `buyerAppFee` (`Fee` в адене) и
`sellerAppFeePercent` / `buyerAppFeePercent`.
Процентная комиссия за покупку в магазине — исключение, потому что она может браться в нескольких предметах:
`BuyFromShopResult.appFee` — список `Fee`, пустой, когда ничего не взято, и отказ несёт такой же список под `appFee`. Её
настройки — `PercentFeeSettings` (`character.shop.buyFee`).

## Вставка атрибута в предмет

`EnchantItemAttributeCommand` просит хост вставить атрибут в предмет персонажа камнями атрибута: до `count`
попыток подряд одной стопкой камней, как это делает окно атрибута игрового клиента. Она выполняется для тех же
персонажей, что и заточка: в игре с клиентом протокола 557 или вне игры. Команда называет предмет
(`itemId`, `itemTemplateId`), камень (`stoneItemId`, `stoneItemTemplateId`) и `count`; хост проигрывает пакеты самого
клиента в обработчики самой игры (`EnchantItemAttributeScenario`), поэтому проверка, предел, шанс и броски — игры. Ответ
— `EnchantItemAttributeResult`: `attribute`, который лёг на предмет (броня получает противоположный камню),
`previousPower` и `power`, `successCount` и `failCount`, причина остановки `stopReason` (`AttributeEnchantStopReason`:
`COUNT_DONE`, `STONES_EXHAUSTED`, `INSUFFICIENT_FEE`, если верны несколько — первая в этом порядке, и `LIMIT_REACHED`,
когда серию оборвал предел) и, как у заточки, `received`, `items`, `deletedItemIds` и `observedAt`. Неудачная попытка
тратит свой камень и никогда не снижает атрибут. Отказ значит, что ничего не потрачено; повтор с тем же `idempotencyKey`
отвечает записанным результатом. Отказ после списания камней и падение — `OUTCOME_UNKNOWN`, окончательно: серия второй
раз не выполняется.

`CheckEnchantItemAttributeCommand` называет камень, предмет или оба и отвечает парами, которые подходят сейчас:
`CheckEnchantItemAttributeResult.entries` (`AttributeEnchantEntry`: id и шаблоны предмета и камня, `attribute`, текущая
`power`, `nextPower` после одной удачной попытки, `maxPower`, до которой этот камень поднимет этот предмет, и
`successChancePercent`, `null`, если хост его не
раскрывает). Пара попадает в список ровно тогда, когда проходит собственная проверка движка перед попыткой, поэтому
пары на пределе в нём нет. Неподходящая пара — пустой список, а не отказ.

Отказ несёт `EnchantItemAttributeRefusalReason` под `EnchantItemAttributeRefusal.REASON`; всё, в чём игра отказывает
паре, включая достигнутый предел, — `STONE_NOT_APPLICABLE`. `CHARACTER_ONLINE` и `CHARACTER_BUSY` значат то же, что у
заточки. Настройка —
`AppRules.character().itemAttribute().enabled()` (ключ `app.character.item-attribute.enabled`, по умолчанию выключен;
`FEATURE_DISABLED`), а `AppRules.character().itemAttribute().attemptFee()` берёт комиссию за каждую сделанную попытку:
если её хватает лишь на часть попыток, проходят они и пачка останавливается с `INSUFFICIENT_FEE`, если ни на одну — это
отказ `INSUFFICIENT_FEE`. Какие предметы — камни атрибута, задаёт реестр `AttributeStoneProvider`: тот же объект реестра
даёт шаблону предмета подтип `ATTRIBUTE_STONE`. Хост без вставки атрибута отвечает `UNSUPPORTED_COMMAND`.

## Аугментация предмета

`RollItemAugmentationCommand` просит хост один раз применить камень жизни к предмету персонажа, в игре или вне её, как
это делает окно аугментации игрового клиента. Команда называет предмет (`itemId`, `itemTemplateId`), камень жизни
(`lifeStoneItemId`, `lifeStoneItemTemplateId`) и, когда движок берёт плату за ролл, `acceptedGameFee`, на которую
согласился игрок; хост выполняет собственную проверку движка перед роллом, материалы, цену и ролл. На чистый предмет
выпавшая аугментация вставляется сразу (`AugmentationRollOutcome.APPLIED`). На аугментированном предмете сборка с
режимом просмотра оставляет предмет как есть и держит выпавшую аугментацию кандидатом персонажа (`CANDIDATE`): игрок
сравнивает их и либо применяет кандидата, либо роллит снова. `RollItemAugmentationResult` несёт `outcome`,
`previousAugmentation`, выпавшую `augmentation`, взятые `appFee` и `gameFee` и, как у заточки, `items`,
`deletedItemIds`, `received` и `observedAt`. Каждый ролл тратит камень жизни, материалы и комиссии, что бы ни выпало.

`ApplyItemAugmentationCommand` называет предмет и `candidate`, которого видел игрок; хост вставляет его, только пока
он всё ещё кандидат персонажа, иначе отвечает `CANDIDATE_CHANGED`. У персонажа не больше одного кандидата: любой
следующий ролл, на любом предмете и из игрового клиента тоже, заменяет или стирает его; ролл, которому
отказано до трат, его не трогает. Применение бесплатно.

`CheckRollItemAugmentationCommand` называет камень жизни, предмет или оба и отвечает парами, которые движок принимает
сейчас: `CheckRollItemAugmentationResult.entries` (`AugmentationRollEntry`: id и шаблоны предмета и камня, `materials`,
которые ролл тратит помимо камня, `gameFee` движка, `outcome`, который даст ролл, и текущая `augmentation` предмета) и
ожидающий `candidate` персонажа (`AugmentationCandidate`), чтобы приложение восстановило экран сравнения, даже когда
камней жизни не осталось. Пары отбираются по тому, что подходит, а не по тому, на что хватает средств. Предмет, которого у
персонажа нет, даёт пустые `entries`, камень жизни, которого нет, — `MATERIAL_NOT_FOUND`.

Отказ несёт `ItemAugmentationRefusalReason` под `ItemAugmentationRefusal.REASON`, с `appFee` / `gameFee`, где причине
они нужны, и приходит до того, как что-то потрачено. `CHARACTER_ONLINE` и `CHARACTER_BUSY` значат то же, что у заточки;
ролл отвечает `CHARACTER_BUSY` и тогда, когда собственное окно игрока в игре держит кандидата. Повтор с тем же `idempotencyKey` отвечает записанным результатом,
а исход, который нельзя определить, — `OUTCOME_UNKNOWN`, окончательный. Настройка —
`AppRules.character().itemAugmentation().enabled()` (ключ `app.character.item-augmentation.enabled`, по умолчанию
выключен; `FEATURE_DISABLED`), а `AppRules.character().itemAugmentation().rollFee()` берётся за каждый ролл. Какие
предметы — камни жизни, решает реестр `LifeStoneProvider`: тот же объект реестра даёт шаблону предмета подтип
`LIFE_STONE`. Хост без аугментации предметов отвечает `UNSUPPORTED_COMMAND`.

Встроенный хост хранит кандидата в адаптере через `NxAdapter.augmentationCandidates()` (`NxAugmentationCandidates`),
чтобы оплаченный кандидат пережил перезапуск: `put` сохраняет кандидата персонажа в вашей транзакции с `rolledAt` по
вашим часам в момент ролла (целые секунды), `find` читает его, `delete` и `deleteIfRollKey` удаляют, а `pruneOld(age)`
убирает строки, выкрученные раньше чем `age` назад, чей ролл завершён: передавайте
`AppRules.character().itemAugmentation().candidateTtl()` и вызывайте его рядом с `pruneOld()` квитанций команд. Как и
квитанции, хранилище никогда не коммитит ваше соединение, а любой вызов бросает исключение, пока схема адаптера не
мигрирована. Игровых правил в нём нет: подходит ли сохранённый кандидат к предмету и моложе ли он `candidateTtl()`,
проверяете вы; `candidateExpiresAt` ответа ролла и `AugmentationCandidate.expiresAt` проверки равны `rolledAt` плюс этот
срок.

## Надеть и использовать предмет

`SetItemEquippedCommand` надевает или снимает предмет, `UseItemCommand` использует одну штуку расходника. У игрового
клиента на оба действия один пакет, и он переключает: отправленный для надетого предмета, он его снимает. Поэтому
команда называет желаемое состояние, а хост отвечает `OK` без пакета, если предмет уже в нём.

Приложение показывает действия по двум признакам `ItemTemplate`, и хост проверяет те же признаки перед действием:

- **`equippable`:** использование предмета клиентом надевает его на персонажа. У стрел, болтов, наживки, скинов и
  экипировки питомцев — `false`.
- **`usable`:** одно использование берёт одну штуку этого же предмета, каждый его скилл действует на самого персонажа, а
  каждый эффект безопасно предложить из приложения: баф, восстановление HP, MP или CP, снятие эффектов, SP, опыт,
  vitality, fame, рекомендации и PC points, счётчики кармы и PK, защита от потерь при смерти, noblesse blessing, сброс
  лимита входа в инстанс, волосы и лицо. Всё остальное — `false`:
  коробки, телепорты, призыв, трансформации, книги и любой эффект, которого правило не знает.

Оба результата несут строки всех изменившихся предметов, вместе с вытесненными из слотов. Отказ кладёт
`ItemUseRefusalReason` под `ItemUseRefusal.REASON` и значит, что ничего не потрачено, кроме `OUTCOME_UNKNOWN`: после него
команда больше не выполняется. С `REUSE_DELAY` хост, который знает остаток отката, добавляет
`ItemUseRefusal.REUSE_REMAINING_MS`.

Обмен играют `SetItemEquippedScenario` и `UseItemScenario` из `l2-protocol-game-p557-mapper`. Второму runner передаёт две
вещи: количество предмета прямо перед пакетом и id скиллов, которые он применяет, потому что сервер может назвать
скилл, а не предмет, когда откат не закончился.

## Магазины из приложения

`OpenShopCommand` открывает магазины игры из приложения, `BuyFromShopCommand` покупает одну позицию. Обе называют `opener`
(NPC по id шаблона или Community Board) и `path`: кнопки и ссылки, которые нажал игрок, каждая со своим номером в
диалоге, подписью (`null` у кнопки без текста, с одной иконкой) и значениями полей ввода. На каждую команду хост открывает opener и проигрывает каждый клик на
диалоге, который только что получил, поэтому что показывает страница и сколько стоит товар, решают обработчики самой
игры.

- **До первого клика** проверьте настройки: `AppRules.character().shop().enabled()` и `communityBoard()`
  (`FEATURE_DISABLED`), `npcTemplateIds()` (`NPC_NOT_ALLOWED`). Перед каждым кликом проверьте, что разрешаете его из
  приложения (`ACTION_NOT_ALLOWED`) и что его номер и подпись всё ещё совпадают (`WINDOW_CHANGED`).
- **Открытие** отвечает `OpenShopResult`: `HtmlDialog` или `ShopSnapshot`. Html уходит с номерами кликов в `data-click` и
  без bypass-ключей сервера. На пустой `path` ответ — собственный диалог opener. `HtmlDialog.buttons` перечисляет кнопки и
  ссылки html: `click` и `label` для следующего клика и `type` — что откроет кнопка (`HTML_DIALOG`, `SHOP`) или
  `NOT_ALLOWED`, если вы отклоните клик; `null` — заранее неизвестно. Тип и отказ решает одно правило.
- **Покупка** сначала сравнивает живую позицию с `expectedIngredients`, ингредиентами одной покупки, какими их видел
  игрок; другой магазин, отсутствие позиции или другие ингредиенты — `PRICE_CHANGED`, и ничего не потрачено. `paid`
  включает налог игры; `received` содержит только то, что попало в инвентарь.
- **Комиссия** — `AppRules.character().shop().buyFee()` (`PercentFeeRules`): для каждого шаблона предмета из
  `itemTemplateIds()`, который есть в цене, цена в нём, умноженная на `amount` и `percent()` / 100, с округлением вверх; берётся после
  покупки. Цену и комиссию вместе проверяйте до пакета покупки (`INSUFFICIENT_FEE`, со списком `Fee` под
  `BuyFromShopRefusal.APP_FEE`).

Отказ обеих команд кладёт `ShopRefusalReason` под `BuyFromShopRefusal.REASON` и значит, что ничего не потрачено, кроме
`OUTCOME_UNKNOWN`: после него покупка больше не выполняется. Повтор покупки с тем же `idempotencyKey` отвечает записанным
результатом.

## Почта игрока из приложения

С почтой персонажа работают шесть команд в `kafka.commands.mail`, все привязаны к владельцу через `characterId`:
`SendPlayerMailCommand`, `AcceptMailCommand`, `ReturnMailCommand`, `CancelMailCommand`, `DeleteMailCommand` и
`ReadMailCommand`. Контракт требует только то, что видит игровой клиент, поэтому хост внутри сервера и headless-клиент
заполняют его одинаково. Первые четыре несут `ownerVerified`, `deadline` и `idempotencyKey`; delete и read меняют только
флаг и идемпотентны без них. `SendMailCommand` (системная почта) в это семейство не входит.

Команда над существующим письмом называет его через `MailRef` (`domain.mail`: `mailId` и `expiresAt`). Сервер может
отдать id удалённого письма новому, поэтому личность письма — id вместе со сроком, а единственное сравнение —
`MailRef.equals`: Unix-секунды `expiresAt`, ограниченные максимумом `int`, поэтому ref,
прочитанный из клиентского пакета, совпадает с настоящим сроком и после 2038 года. Живое письмо под этим `mailId` с
другим сроком — `MAIL_NOT_FOUND`, пакет не отправляется.

- **Send:** `receiverName` и nullable `receiverCharacterId`, `title`, nullable `body`, `items` (`PlayerMailItem`:
  `itemId`, `itemTemplateId`, `count`), nullable `adena` и nullable `codAdena`. В `items` нет стопки адены, нет
  повторяющегося `itemId` и только положительные количества. Хост, умеющий разрешать имена, отвечает
  `RECEIVER_NOT_FOUND`, если имя теперь принадлежит другому персонажу, чем `receiverCharacterId`; хост, видящий только
  имена, id игнорирует. Результат несёт `mailId` и nullable `gameFee` и `appFee`.
- **Accept:** `mail`, nullable `codAdena`, на которую игрок согласился (`null` — без наложенного платежа), и nullable
  `acceptedGameFee`. Письмо с другой суммой — `COD_CHANGED` с живой суммой под `MailRefusal.COD_ADENA`; сбор игры выше
  согласия — `GAME_FEE_REQUIRED`; оба отказа приходят до любого пакета. Результат несёт полученные предметы
  (`MailItemMovement`) и nullable комиссии.
- **Return, cancel, delete:** `ReturnMailCommand` и `CancelMailCommand` несут `mail`; `DeleteMailCommand` несёт `mail` и
  `MailDeletionSide side` (в возвращённом письме персонаж всегда `RECEIVER`). Что игра ответит молчанием, хост решает до
  пакета: системное письмо или письмо без вложений — `MAIL_NOT_RETURNABLE`, delete письма с вложениями —
  `MAIL_HAS_ATTACHMENTS`, письмо, которое эта сторона уже удалила, — `OK`. Cancel после того, как получатель забрал
  предметы, — `MAIL_ALREADY_ACCEPTED`.
- **Read:** `mail`; уже прочитанное письмо отвечает `OK`. Delete и read отвечают `OK` только после того, как сохранённый
  флаг прочитан обратно.

Отказ означает, что ничего не потрачено и не перемещено. После отказа или молчания игры хост сравнивает письмо, его
вложения и предметы персонажа по шаблону и количеству с состоянием до пакета: без изменений — отказ, изменилось или не
доказуемо — `OUTCOME_UNKNOWN`, который никогда не выполняется повторно под тем же ключом. Всё семейство делит один
словарь: `MailRefusalReason` (пакет `kafka.commands.mail.model`; javadoc enum называет `CommandStatus`, с которым идёт
каждая причина) пишется под `MailRefusal.REASON`, рядом с ключами extensions из `MailRefusal` (`itemId`, `side`,
`requiredAdena` и `availableAdena`, `requiredSlots` и `freeSlots`, `gameFee`, `appFee`, `codAdena`), которые есть, только
когда хост знает значение. Потребитель старого api, встретивший незнакомую причину на команде, которая тратит или
перемещает, читает исход как неизвестный, а не как отказ. Хост, чья игра держит паузу между двумя письмами, отвечает
`RATE_LIMITED` с `MAIL_SEND_TOO_SOON`.

События почты следуют той же личности. `MailSentEvent` несёт `mail` (`MailRef`), nullable `sentAt` (`null`: письмо
увидели, но не его отправку), nullable `type` (`MailType`: `PLAYER` или `SYSTEM`), `returned`, `sender` и `receiver`
(`MailParty`: nullable `characterId` и `name`), nullable `title` и nullable `content` (`MailContent`: `body`,
`attachments`, `codAdena`). `content = null` значит «пока не известно», как у письма, которое headless-хост увидел
только в списке; пустые `attachments` значат «вложений нет». У отправителя системного письма нет id (`characterId =
null`, не `0` и не `-1`), а имя — автор, с которым письмо создано, `null`, если автора нет, и никогда не заглушка,
которую показывает клиент. Возвращённое письмо — `PLAYER`, какой бы код отправителя ни использовал сервер. Хост может
отправить `MailSentEvent` повторно для того же письма под новым `eventId`, когда узнает больше; потребитель уведомляет о
письме или считает его один раз на сервер и `MailRef`. `MailAcceptedEvent`, `MailReturnedEvent`,
`MailCancelledEvent`, `MailDeletedEvent` и `MailReadEvent` несут `mail` (`MailRef`) вместо голого id; id персонажей и
новый id предмета в них nullable. Хост собирает каждое событие до того, как освободит письмо, поэтому событие удалённой
строки всё равно несёт её срок. `MailItemMovement` и `MailDeletionSide` лежат в `kafka.events.mail.model`.

Хост публикует событие перехода, какой бы путь его ни вызвал: игровой клиент, команда или истечение срока письма
(`MailReturnedEvent` или `MailDeletedEvent` со стороной `RECEIVER`). Публикует после сохранения изменения, в том числе
когда вложения не двигались. Send, accept, return и cancel исполняются не больше одного раза на `idempotencyKey`: хост
записывает ключ до пакета, повтор завершённой команды получает сохранённый результат, а повтор команды, чей конец не
записан, — `OUTCOME_UNKNOWN`.

`GameSettings.mail` (`MailSettings`) несёт `feeAdena`, `feeAdenaPerAttachment`, `maxTitleLength`, `maxBodyLength` и
`maxAttachments`; `null` значит «не известно», а группа со всеми полями `null` говорит, что почта работает. Опубликованный
снимок без группы `mail` значит, что в сборке почты нет. Адена, которую отправитель платит за одно письмо, —
`feeAdena + feeAdenaPerAttachment * attachedLines`, каждая строка вложенного предмета считается один раз независимо от
количества.

## Клан-дивизионы

Клан-дивизион — группа кланов одного сервера с общим допуском к осадам, зонам или боссам; какие дивизионы есть и кто в
них состоит, решает хост. Хост публикует `ClanDivisionSnapshotEvent` (семейство `clan`): по
`ClanDivisionSnapshotEntry` на дивизион с `code` (UPPER_SNAKE, идентификатор), локализованным `name`, `sortOrder`,
`parts` и `clans`. Часть (`ClanDivisionPart`) — право регистрироваться на осады дивизиона (`SIEGE`) или допуск к его
боссам (`EPIC_BOSS`, `RAID_BOSS`, с `npcId` босса, если хост держит список на каждого босса, `null`, если один список
на всех). Часть также называет, что она открывает: `castleIds` у части `SIEGE` (замки, осады которых относятся к
дивизиону), `npcIds` у общего списка боссов (боссы, которых он покрывает); у остальных частей и когда называть нечего
оба списка пусты. Внутри дивизиона часть определяется ключом (`ClanDivisionPartKey`: `type` + `npcId`). `clans`
перечисляет каждый клан хотя бы с одной частью и ключи частей, которых у него нет: пустой `missing` — член дивизиона,
непустой — клан, записанный частично. `complete = true` перечисляет все дивизионы сервера, и платформа удаляет
отсутствующие; `complete = false` перечисляет часть и ничего не удаляет. Публикация — при изменении и по heartbeat;
потребитель хранит самый новый `eventId`.

`ChangeClanDivisionsCommand` просит хост выдать клану части из `add` и забрать части из `remove`, каждая —
`ClanDivisionPartRef` (`code` дивизиона и ключ части): весь дивизион — это все части, которые перечисляет снимок,
частичная запись — некоторые из них. До любых изменений хост проверяет только, что каждый дивизион и каждая часть
существуют; какие сочетания допустимы, решает платформа, а не хост. Хост отвечает `ChangeClanDivisionsResult` (все
части клана после изменения) и публикует новый снимок. Отказы: `NOT_FOUND` (нет клана), `VALIDATION_FAILED` с причиной
`UNKNOWN_DIVISION` или `UNKNOWN_PART` и первой ошибочной ссылкой в `ClanDivisionRefusal.PART`, `COMMAND_EXPIRED`.

## Смерти и респаун NPC

Хост сообщает о смертях и респауне NPC в семействе `npc`; о каких NPC сообщать (например, о рейд-боссах и эпических
боссах), решает он сам, а тип NPC на провод не попадает: платформа берёт его из шаблона NPC.

`NpcDeathEvent` — одна смерть: `npcTemplateId`, reflection и позиция, убийца (`killerType` с `killer` для персонажа,
убийство питомцем или саммоном несёт его владельца, или `killerNpcTemplateId` для NPC; конструктор отклоняет любую другую пару), `participants`, `dropOwner` и
выпавшие `drops` (`itemTemplateId`, `itemTemplateCount`, `enchantLevel`). Собирайте его в том же вызове смерти, который выдаёт дроп, из того же расчёта защиты лута:
`participants[].damage` — только урон, который игра засчитала для защиты лута (урон саммонов суммируется во владельца,
`0` — персонаж участвовал без засчитанного урона), а `dropOwner` — персонаж, которому игра дала защиту; если её получила
группа, party или командный канал в `dropOwner` называют эту группу. Люди — `CharacterSnapshot`, собранные в момент
смерти. Источник, который не видит поле, отправляет `null` (неизвестно), а не пустой список (нет).

`NpcRespawnSnapshotEvent` — полное состояние респауна всех NPC, которых отслеживает хост, с периодичностью хоста: для
каждого NPC его `status` (`ALIVE`, `IN_COMBAT`, `DEAD`), правило `respawn`, а только при `DEAD` — `nextRespawnAt` (момент,
который выбросила игра) и `windowStartAt` (начало текущего окна, только для правила с `window`). `NpcRespawnRule` содержит ровно одно из `delay`
(после смерти, ISO-8601, например `PT6H`) или `schedule` (RFC 5545 в UTC: `DTSTART:<UTC>Z` и одна или несколько строк
`RRULE`, их объединение) и необязательное `window`: NPC появляется в случайный момент из `[base, base + window]`. Хост,
у которого слоты расписания с разными окнами, отправляет `respawn = null`.

## Чат с приложением

Каналы, ключи метаданных и аудитории — enum, имена которых и есть строки на проводе: `ChatChannel` (канал, который
есть в сборке, но не назван в enum, передаётся как `ChatChannel.unknownToken(rawType)`, `UNKNOWN_<int>`),
`ChatMetadataKey` (ключ в map — `key()`) и `ChatAudience`. Отказ `SendChatMessageCommand` пишет имя
`SendChatMessageRefusalReason` под ключом `SendChatMessageRefusal.REASON`.

`AppRules.chat().enabled()` включает чат с приложением целиком: выключенным хост не публикует игровой чат и отклоняет
любую `SendChatMessageCommand` от персонажа с `CHAT_DISABLED`; команда без `senderCharacterId` (объявление, строка от
имени стаффа) уходит как раньше. `chat().onlineSendChannels()` и `chat().offlineSendChannels()` (множества `ChatChannel`,
каждый с `sendableFromApp()`, в офлайн-списке ещё и с `sendableOffline()`) перечисляют, куда приложение может писать,
пока персонаж в игре и вне её; хост выбирает список по состоянию персонажа в момент выполнения команды и отклоняет
канал вне списка с `CHANNEL_DISABLED`. `SendChatMessageCommand.offlineDelivery = false` просит хост отклонить `WHISPER`
адресату, который не в игре, с `TARGET_OFFLINE` вместо доставки только в приложение; `null` читается как `true`. На
каждом `WHISPER` хост заполняет `SendChatMessageResult.targetInGame`: `true`, когда пакет ушёл в игровой клиент
адресата, `false`, когда сообщение ушло только в приложение. Такой шёпот ещё и несёт
`ChatMetadataKey.UNDELIVERED = "true"` в своём `ChatMessageEvent`. Ключи `app.chat.*` см. в
[конфигурации](/ru/adapter/configuration/#файл-настроек-приложения).

## Конфигурация

Своих ключей нет.
