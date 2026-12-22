---
title: Migration guide
description: Steps to upgrade the adapter across breaking changes.
---

This page lists the steps a host has to take when an adapter release breaks compatibility. Releases without an entry
here are drop-in: bump the version and restart.

## How breaking changes are announced

- Every module is versioned on its own (`core/v…`, `api/v…`, `db-sync/v…`), and every release appears in the
  [changelog](/adapter/changelog/) with its notes.
- A release that needs action from the host gets a section on this page, newest first: which module and version,
  what changed, and what to do.
- The documentation always describes the current version.

## nx-gs-adapter-api 0.172.0, core 0.74.0, protocols 2.7.0: buttons of a shop dialog, a fractional fee percent

Breaks the source of code that builds `HtmlDialog`, `OpenShopScenario` or `BuyFromShopScenario`.

- **`HtmlDialog.buttons`** (`HtmlDialogButton`) is required: every button and link of the html in order, with its `click`,
  `label` and `type`. The scenario builds the list; take it from `OpenShopOutcome.HtmlDialog`.
- **The scenarios take a function in place of the check:** a bypass in, `HtmlDialogButton.Type` out. `NOT_ALLOWED` refuses the
  click, as `false` did; `null` means the type is unknown beforehand, and the click passes. The function is also called for
  every button of the last page, there with the inputs of the button not filled, so it must change nothing.
- **A click on an action of the client itself** (`link`) is refused with `ACTION_NOT_ALLOWED`, not `WINDOW_CHANGED`.
- **The percent of the purchase fee is fractional:** `PercentFeeRules.percent()` and `PercentFeeSettings.percent` are `Double`,
  0.1 to 100 in steps of 0.1, and `PercentFeeRules.PERCENT` is gone. Take api and core together. Count in tenths, not in
  `double`: `ceilDiv(price * round(percent * 10), 1000)`.

## nx-gs-adapter-api 0.171.0, core 0.73.0, protocols 2.6.1: the game's shops from the app

Breaks source, binary and wire compatibility of `BuyFromShopCommand`, which had no handler anywhere, and the source of
code that calls the `CharacterSettings` constructor. Take api and core together. A host without the handlers answers
`UNSUPPORTED_COMMAND`, and the new settings are off by default. How a host handles the commands:
[the api module page](/adapter/modules/nx-gs-adapter-api/#shops-from-the-app).

- **`BuyFromShopCommand` names the way to the shop.** It gains `opener` (`ShopOpener`: an NPC or the Community Board),
  `path` (at most 8 `ShopClick`) and `locale`; `count` becomes `amount`; `appFeePercent`, `acceptedAppFee` and
  `acceptedGameFee` are gone. The host reads the fee from its own settings.
- **`BuyFromShopResult`:** `appFee` becomes a list of `Fee`, empty when none; `gameFee` is gone, the game's tax is part of
  `paid`.
- **Refusals:** `ShopRefusalReason` replaces `ShopPurchaseRefusalReason` with another set of reasons, and
  `BuyFromShopRefusal.GAME_FEE` is gone. `BuyFromShopRefusal.APP_FEE` holds a list of `Fee`.
- **New command `OpenShopCommand`** answers `OpenShopResult`: the html dialog or the shop the last click opened.
- **New library `l2-protocol-game-html`** (Java 21, jsoup) reads, clicks and sanitizes the game's html dialogs: it numbers
  the clicks a `path` names and takes the server's bypass keys out of the html.
- **Settings:** new keys `app.character.shop.*` in the
  [app settings file](/adapter/configuration/#app-settings-file), read through `AppRules.character().shop()`. The
  `CharacterSettings` constructor takes `shop` (`ShopSettings`) last; `CharacterSettings.builder()` compiles unchanged.

## nx-gs-adapter-api 0.170.0, protocols 2.5.0: wearing and using an item

Breaks source and binary compatibility of one constructor; the wire only gains fields. `ItemTemplate` has two new nullable
flags, `equippable` and `usable`, which its constructor takes right after `consumable`. Code that uses
`ItemTemplate.builder()` compiles unchanged and must be rebuilt only when it calls the constructor.

- **Fill the flags** in your `ItemTemplateProvider` by the rules of the
  [api module page](/adapter/modules/nx-gs-adapter-api/#wearing-and-using-an-item). Until you do, the app offers neither
  action.
- **Handle `SetItemEquippedCommand` and `UseItemCommand`** (package `kafka.commands.item.use`). A host without the handlers
  answers `UNSUPPORTED_COMMAND`.

## nx-gs-adapter-api 0.169.0, core 0.72.0, protocols 2.4.0: player mail through the client's packets

Breaking at source level for code that uses the members below, and on the wire for the player mail commands, their
results, the six mail events and the mail settings. Take api and core together. **The host switches in one release:**
take the new api, change every member below and restart on it; do not send old and new fields side by side. The platform
release that reads both forms of the events goes first; game servers then restart onto the new host release one by one.
`SendMailCommand` and `SendMailResult` did not change (a system mail is not a player's action). The old members are
removed with no deprecated copy: code that names them fails to compile.

The contract now requires only what a game client sees (ids of other characters, the content of an unopened mail and
one host's text limits are not part of it), so a host inside the server and a headless client fill it the same way.
The capability is described in [the api module page](/adapter/modules/nx-gs-adapter-api/#player-mail-from-the-app).

- **`MailRef`** (`domain.mail`: `mailId`, `expiresAt`) names one mail in every command on an existing mail and in every
  lifecycle event. The server may give the id of a removed mail to a new one, so the id and the expiry are the
  identity. Compare refs with `equals`, never the expiry directly: it compares
  Unix seconds capped at the maximum of `int`, because a client packet carries a signed 32-bit field and a real expiry
  after 2038 would never match one read from a packet. A live mail under the id with another expiry is `MAIL_NOT_FOUND`,
  and the host sends no packet.
- **`SendPlayerMailCommand`:** `senderCharacterId` becomes `characterId` (the character that acts), `recipientCharacterId`
  becomes `receiverName` plus the nullable `receiverCharacterId`, `codPrice` becomes `codAdena`. `PlayerMailItem` gains
  `itemTemplateId`, so its line is `itemId`, `itemTemplateId`, `count`; the host refuses an instance that is now another
  template. A host that can resolve names answers `RECEIVER_NOT_FOUND` when the name now belongs to another character
  than `receiverCharacterId`; a host that sees only names ignores the id. `SendPlayerMailResult` did not change.
- **`AcceptMailCommand`:** `receiverCharacterId` becomes `characterId`; `mailId`, `expectedSenderCharacterId` and
  `expectedCodAdena` are replaced by `mail` (`MailRef`) and the nullable `codAdena`, the cash on delivery the player
  agreed to pay (`null` for none; `0` is no longer a value). A mail that asks another amount is `COD_CHANGED` with the
  live amount under `MailRefusal.COD_ADENA`, refused before any packet. **`AcceptMailResult`** loses `mailId` and
  `codPaidAdena`; `items`, `gameFee` and `appFee` stay.
- **`ReadMailCommand`:** `mailId` becomes `mail` (`MailRef`); `characterId` stays, the receiver.
- **New commands `ReturnMailCommand`, `CancelMailCommand` and `DeleteMailCommand`** (package `kafka.commands.mail`),
  owner-scoped by `characterId`. Return and cancel carry `mail`, `ownerVerified`, `deadline` and `idempotencyKey`;
  delete carries `mail` and `MailDeletionSide side` and, like read, changes only a flag, so it has no key and no
  deadline. A host without a handler answers `UNSUPPORTED_COMMAND`. The host decides before the packet what the game
  answers with silence: a system mail or one without attachments is `MAIL_NOT_RETURNABLE`, a delete of a mail with
  attachments is `MAIL_HAS_ATTACHMENTS`, a mail this side already deleted is `OK`, a cancel after the receiver took the
  items is `MAIL_ALREADY_ACCEPTED`. In a returned mail the character is always the receiver. Delete and read answer
  `OK` only after the stored flag was read back.
- **One refusal vocabulary: `MailRefusalReason` and `MailRefusal`** replace `SendPlayerMailRefusalReason`,
  `AcceptMailRefusalReason`, `ReadMailRefusalReason` and `SendPlayerMailRefusal`, `AcceptMailRefusal`,
  `ReadMailRefusal`: six classes become two, with the reason under `MailRefusal.REASON` and the extension keys `itemId`,
  `side`, `requiredAdena` and `availableAdena`, `requiredSlots` and `freeSlots`, `gameFee`, `appFee`, `codAdena`. The
  javadoc of the enum names the `CommandStatus` of every reason. Renamed: `RECIPIENT_NOT_FOUND`, `RECIPIENT_BLOCKED_SENDER`
  and `RECIPIENT_GM_ONLY` become `RECEIVER_NOT_FOUND`, `RECEIVER_BLOCKED_SENDER` and `RECEIVER_GM_ONLY`;
  `ITEM_NOT_TRANSFERABLE` becomes `ITEM_NOT_MAILABLE`; `RECEIVE_FEE_REQUIRED` becomes `GAME_FEE_REQUIRED`;
  `RECIPIENT_INBOX_FULL` and `OUTBOX_FULL` become `MAILBOX_FULL`, whose `side` says whose mailbox is full and is absent
  when the host cannot tell. Removed with no reason of their own: `RECIPIENT_BANNED`, `TOO_MANY_LINES`,
  `ATTACHMENTS_DISABLED`, `MAIL_DELIVERY_FAILED`, `OVERWEIGHT` (`INVENTORY_FULL` also covers a weight limit the game does
  not tell apart), `RECEIVER_DATA_UNAVAILABLE` and the `COMMAND_EXPIRED` token (a passed deadline is the status
  `COMMAND_EXPIRED` without a reason). Changed status: `RECEIVE_FORBIDDEN` moves from `FORBIDDEN` to `INVALID_STATE`, and
  `ADENA_OVERFLOW` of a send from `VALIDATION_FAILED` to `INVALID_STATE`. The extension keys `requiredWeight` and
  `freeWeight` are gone. `RESTORE_IN_PROGRESS` is not in the enum: a restoring host answers `INVALID_STATE`
  with that code, retryable. New: `COD_CHANGED`, `MAIL_ALREADY_ACCEPTED`, `MAIL_HAS_ATTACHMENTS`, `MAIL_NOT_RETURNABLE`,
  `TEXT_TOO_LONG`, `LEVEL_TOO_LOW`, `STORE_OPEN`, `TRADE_OPEN`, `ACTIONS_DISABLED`, `MAIL_SEND_TOO_SOON` (status
  `RATE_LIMITED`) and the rest of the table in the enum's javadoc. A consumer of an older api that meets a reason it does
  not know on a command that spends or moves reads the outcome as unknown, never as a refusal.
- **After a refusal or silence of the game** the host compares the mail, its attachments and the character's items, by
  template and count, with the state before the packet: unchanged is a refusal, changed or not provable is
  `OUTCOME_UNKNOWN`, which is never executed again under the same key.
- **`MailSentEvent`** carries `mail` (`MailRef`), the nullable `sentAt`, the nullable `type` (`MailType`: `PLAYER` or
  `SYSTEM`), `returned`, `sender` and `receiver` (`MailParty`: nullable `characterId` and `name`), the nullable `title`
  and the nullable `content` (`MailContent`: `body`, `attachments`, `codAdena`). It replaces `mailId`,
  `senderCharacterId`, `senderName`, `receiverCharacterId`, `subject`, `body`, `expiresAt`, `codAmount` and
  `attachments`. `content = null` means not known yet (a headless host saw the mail only in the list), an empty
  `attachments` means none, `sentAt = null` means the mail was seen, not its sending, `returned = false` also stands for
  not known. **The sender of a system mail has `characterId = null`, not `0` or `-1`:** a consumer that tested `0` or
  `-1` reads `type`; the name is the author the mail was created with, `null` when it has none, never a placeholder the
  client shows. A returned mail is `PLAYER` whatever sender code the server uses. `codAmount = 0` for none is now
  `content.codAdena = null`.
- **A host may send `MailSentEvent` again for the same mail** under a new `eventId` once it knows more (for example the
  content after the player opened the mail). A consumer notifies about or counts a mail once per server and `MailRef`.
- **`MailAcceptedEvent`, `MailReturnedEvent`, `MailCancelledEvent`, `MailDeletedEvent` and `MailReadEvent`** carry
  `mail` (`MailRef`) instead of `mailId`. The ids of characters (`claimedByCharacterId`, `returnedToSenderId`,
  `cancelledByCharacterId`) are nullable instead of `long`. The host builds every event before it frees the mail, so the
  event of a deleted row still carries its expiry. The event key stays the mail id, 8 bytes big-endian.
- **`MailItemMovement` and `MailDeletionSide` move** from `kafka.events.mail` to `kafka.events.mail.model`: fix the
  imports.
- **`ItemSnapshot.itemId` is nullable** (`Long`, and `Builder.itemId(Long)`): it is `null` only in a mail line of a host
  that does not see the instance, present everywhere else. Calls with a primitive `long` still compile by boxing, but `getItemId()` changes its return type, so recompile and
  handle `null` wherever you read it.
- **`MailSettings`** (`GameSettings.mail`): every field is nullable (`null` = unknown) and the group gains
  `maxTitleLength`, `maxBodyLength` and `maxAttachments` next to `feeAdena` and `feeAdenaPerAttachment`. The constructor
  takes boxed values and five arguments. A host that knows that mail works but none of the numbers publishes the group
  with every field `null`; a published `gamesettings` without the group means the build has no mail.
- **core 0.72.0** reads the mail id from `mail` for the partition key of the six mail events; there is nothing to
  change in the host. **protocols 2.4.0** adds the mail packets and the mail scenarios of protocol 557 to
  `l2-protocol-game-p557-packet` and `-mapper`; a host that does not use the protocol modules ignores it.

## nx-gs-adapter-api 0.168.0, core 0.71.0: candidate lifetime

A candidate of item augmentation is applicable only for a server-wide lifetime after its roll, 5 minutes by default.
Breaking at source and binary level for a host that builds an `AugmentationCandidateRow`, calls `pruneOld()` or the
constructors of `RollItemAugmentationResult` and `AugmentationCandidate`. On the wire the new fields are required for
a reader on this api: a consumer on 0.168.0 cannot read a `CANDIDATE` roll or a check candidate from a host on 0.167.0,
so upgrade the host before or together with its consumer. No db-migrations
bump: the column `rolled_at` exists since db-migrations 0.11.0.

- **`AugmentationCandidateRow` requires `rolledAt`** (`Instant`): set it to your clock at the roll. The row keeps whole
  seconds (a fraction is dropped), the store writes it into `rolled_at` instead of its own clock, and `find` returns it.
- **`NxAugmentationCandidates.pruneOld(Duration age)` replaces `pruneOld()` and the `RETENTION` constant:** pass
  `AppRules.character().itemAugmentation().candidateTtl()`. A row whose roll receipt is still open stays, as before.
- **New app setting `app.character.item-augmentation.candidate-ttl-seconds`** (30 to 3600, default 300), read as
  `ItemAugmentationRules.candidateTtl()`; see [configuration](/adapter/configuration/#app-settings-file). Add it to a
  copy of `l2nx-app.properties` you maintain. The validity rule of a stored row gains one condition: `rolledAt` plus the
  lifetime has not passed. A row past it is stale like any other: the check does not return it and the apply answers
  `CANDIDATE_CHANGED`.
- **`RollItemAugmentationResult.candidateExpiresAt`** (`Instant`): the candidate's `rolledAt` plus the lifetime, set
  exactly with `outcome = CANDIDATE` (the constructor rejects any other pairing). **`AugmentationCandidate.expiresAt`**
  (`Instant`, required): the same value for the stored row the check returns. Both constructors take the new value as
  their last parameter; the builders get `candidateExpiresAt(...)` and `expiresAt(...)`.

## nx-gs-adapter-api 0.167.0, core 0.70.0, db-migrations 0.11.0: item augmentation from the app, `LIFE_STONE`

Breaking at source and binary level only for code that calls the `CharacterSettings` constructor; the rest is
additive: a host without the new handlers answers the commands `UNSUPPORTED_COMMAND`. Take api, core and
db-migrations together: core writes candidates into a table only db-migrations creates, and a forgotten db-migrations
bump boots clean and fails on the first roll.

- **New commands `RollItemAugmentationCommand`, `CheckRollItemAugmentationCommand` and
  `ApplyItemAugmentationCommand`** (package `kafka.commands.item.augmentation`), their results, the refusal vocabulary
  `ItemAugmentationRefusalReason` and the roll outcome `AugmentationRollOutcome`. A roll on a clean item puts the
  augmentation on (`APPLIED`); a roll on an augmented item leaves it as it is and stores the drawn augmentation as the
  character's candidate (`CANDIDATE`), which the apply puts on.
- **New host capability `NxAdapter.augmentationCandidates()`** (`NxAugmentationCandidates`): the one pending candidate
  per character, stored in the new adapter table `l2nx_augmentation_candidates` so a paid candidate survives a
  restart. It follows the rules of `NxAdapter.commandReceipts()`: methods taking a `Connection` join your
  transaction, and every call throws until the schema is migrated. Call its `pruneOld()` next to the receipts'
  `pruneOld()`.
- **New item subtype `EtcItemType.LIFE_STONE`**, decided only by the life stone registry: for an item your
  `LifeStoneProvider` publishes, set `ItemTemplate.etcItemType` to `etcItemType()` of its `LifeStone` record; an item
  the registry does not hold keeps the subtype you map from its engine type. Send it only after the platform of your project knows the value; a
  platform that does not know it skips the item template.
- **`CharacterSettings` takes a fifth constructor parameter `itemAugmentation`** (`ItemAugmentationSettings`:
  `enabled` and the required `rollFee`; the group is nullable: `null` from a host whose adapter predates it, read as no
  item augmentation on this server). Code that calls the constructor adds the argument or switches to the builder,
  which gets `itemAugmentation(...)`.
- **New app settings, off by default:** `app.character.item-augmentation.enabled` and
  `app.character.item-augmentation.roll-fee.*` (`enabled`, `item-template-id`, `item-template-count`); see
  [configuration](/adapter/configuration/#app-settings-file). Add them to a copy of `l2nx-app.properties` you maintain.
  A host that runs the commands reads `AppRules.character().itemAugmentation()`.
- db-migrations adds the table `l2nx_augmentation_candidates` (changesets `0025-augmentation-candidates-table-mariadb-mysql`
  and `0026-augmentation-candidates-table-postgresql`).

## nx-gs-adapter-api 0.166.0: game tax of a shop purchase (`gameFee`)

Additive: nothing is renamed or removed. `BuyFromShopCommand` has no handler yet, so a host that does nothing keeps
working.

- `BuyFromShopCommand` gains `acceptedGameFee` (`Fee`, `null` when the app showed no tax): the most game tax the player
  consented to.
- `BuyFromShopResult` gains `gameFee` (`Fee`, `null` when none): every tax the game charged on the purchase, as in its
  own window (the castle tax of a taxed shop). It is not part of `paid` and not part of `appFee`; the app fee comes on
  top.
- New refusal `GAME_FEE_REQUIRED` (`ShopPurchaseRefusalReason`, `INVALID_STATE`) when the consent is missing or below the
  tax; the required tax is under `BuyFromShopRefusal.GAME_FEE` (`"gameFee"`), one `Fee` object.

## nx-gs-adapter-api 0.165.0, nx-gs-gd-sync-core 0.23.0: shop catalog (`ShopProvider`), `BuyFromShopCommand`

Additive: nothing is renamed or removed, a host that does nothing keeps working. A host without the provider publishes
no shops, and a host without a handler answers the new command `UNSUPPORTED_COMMAND`. Take the api and gd-sync-core
together: gd-sync-core registers the new entity.

- **New game data provider `ShopProvider`** (entity `shop`, record `Shop` in the package
  `app.l2nx.gs.adapter.api.kafka.sync.gd.shop`; the shared types are in `domain.shop`). One record per shop your engine
  loaded, as it applies it (overlays and rate multipliers included): exchange lists, NPC buy lists and limit shops,
  with their entries and the ways a player opens the shop in the game. The entry id is the id the game protocol uses to
  buy that entry. `id` is unique only within the shop `type`. Until the engine has loaded its shops `snapshot()` returns
  `null`; an empty collection means the server has no shops, and the platform deletes every shop of that server.
  Register the provider in `META-INF/services` like the other game data providers.
- **New command `BuyFromShopCommand`** (package `kafka.commands.shop`): buys an entry of a shop `count` times for a
  character out of the game. This release ships the contract only: no handler is required, and a host without one
  answers `UNSUPPORTED_COMMAND`. A host that implements it checks the live ingredients against
  `expectedIngredients` (`PRICE_CHANGED` when they differ), takes the ingredients and the app fee, gives the products
  and answers `BuyFromShopResult` with what was paid, the fee and what was received. Every refusal comes before
  anything is spent and carries a `ShopPurchaseRefusalReason` under `BuyFromShopRefusal.REASON`; `INSUFFICIENT_FEE`
  also carries the required fee under `BuyFromShopRefusal.APP_FEE`. A retry with the same `idempotencyKey` never buys
  twice.

## nx-gs-adapter-api 0.164.1, core 0.69.1: the fee standard (`Fee`)

Breaking at source level for code that uses the members below, and on the wire for the mail, enchant, attribute enchant
and private store commands, results and refusals. Take the api and core together. **The host switches in one
release:** take the new api, rename every member below and restart on it; do not send old and new fields side by side.
The platform release that reads both forms goes first; game servers then restart onto the new host release one by one.

Every fee now travels as one type, `app.l2nx.gs.adapter.api.domain.fee.Fee` (`itemTemplateId`, `itemTemplateCount`, both
positive; `Fee.of(id, count)`). A zero fee is `null`, never a `Fee` with count `0`. The old members are removed with no
deprecated copy: code that names them fails to compile.

- **Mail.** `SendPlayerMailResult.feeAdena` is replaced by `gameFee` (the game's postage you charged, `null` when none)
  and `appFee` (the app's send fee you took, `null` when none). `AcceptMailResult.receiveFeeAdena` is replaced by
  `gameFee` (the receive fee) and `appFee` (the app's accept fee); `codPaidAdena` stays. `AcceptMailCommand.acceptedFeeAdena`
  (`Long`) is `acceptedGameFee` (`Fee`).
- **Enchant.** `EnchantItemResult` and `EnchantItemAttributeResult` gain `appFee`: the app's attempt fee you took (for an
  attribute batch, the sum over its attempts), `null` when the fee is off. Pass it in the builders.
- **Private store.** `BuyFromPrivateStoreResult`: `buyerFeeAdena` and `sellerFeeAdena` become `buyerAppFee` and
  `sellerAppFee` (`Fee` in adena, `null` when none); `SellToPrivateStoreResult` likewise. The `buyerFeePercent` and
  `sellerFeePercent` fields of `BuyFromPrivateStoreCommand`, `SellToPrivateStoreCommand` and the `StartPrivateStore*`
  commands become `buyerAppFeePercent` and `sellerAppFeePercent`.
- **Refusals.** The extension keys `ITEM_TEMPLATE_ID`, `ITEM_TEMPLATE_COUNT` and `FEE_ADENA` of `SendPlayerMailRefusal`,
  `AcceptMailRefusal`, `EnchantItemRefusal` and `EnchantItemAttributeRefusal` are replaced by `APP_FEE` (`"appFee"`) and,
  for mail accept, `GAME_FEE` (`"gameFee"`). The value is the required fee as one `Fee` object: `appFee` goes with
  `INSUFFICIENT_FEE`, `gameFee` with `RECEIVE_FEE_REQUIRED`. The reasons keep their names.
- **Private store events.** The `PrivateStoreMetadataKey` constants `BUYER_FEE_ADENA`, `BUYER_FEE_PERCENT`,
  `SELLER_FEE_ADENA`, `SELLER_FEE_PERCENT` become `BUYER_APP_FEE_ADENA`, `BUYER_APP_FEE_PERCENT`, `SELLER_APP_FEE_ADENA`,
  `SELLER_APP_FEE_PERCENT` (the stamped keys are now `buyer_app_fee_adena` and so on). `PrivateStoreFee` is removed:
  `PrivateStoreMetadata.buyerAppFee` / `sellerAppFee` return a `Fee` (adena, `null` when absent or `0`) and
  `buyerAppFeePercent` / `sellerAppFeePercent` return an `Integer`.
- Settings are unchanged: `FeeRules`, `FeeSettings` and the `<prefix>-fee.*` keys stay as they are.

See [nx-gs-adapter-api](/adapter/modules/nx-gs-adapter-api/#fees-of-app-commands).

## nx-gs-adapter-api 0.163.0: safe attempts in the enchant check, complete enchant target lists

Breaking at source level for code that calls the `EnchantTarget` / `EnchantSupportOption` constructors (a new
`safe` parameter); `builder()` code still compiles. Only the api changes: take it alone.

- **`EnchantTarget.safe` and `EnchantSupportOption.safe`** (`Boolean`, nullable): `true` when the attempt cannot
  fail, that is when your engine's chance is `100`. Send it even when your server hides the chance itself; send
  `null` only when you cannot tell.
- **`targetItemTemplateIds` of `EnchantScroll` / `EnchantSupportItem` is now the complete list**: every item
  template your engine accepts for the scroll or support item, whatever decides it (type, grade, an explicit item list,
  the slot group of the scroll, a per-item enchant switch). An empty list now means no target, no longer "any item of
  the type and grade". Compute it by running your engine's template-level check over every item template.

## nx-gs-adapter-api 0.162.0: support items and next power in the enchant checks

Breaking at source level for code that builds `CheckEnchantItemCommand` with a support item or builds
`EnchantTarget` / `AttributeEnchantEntry`. Only the api changes: take it alone, core and the other modules stay.

- **`CheckEnchantItemCommand` no longer names a support item**: `supportItemId` and `supportItemTemplateId` are removed,
  with no deprecated copy. The check answers every support item instead.
- **`EnchantTarget` carries `supportOptions`** (`List<EnchantSupportOption>`, new class in
  `kafka.commands.item.enchant.model`): every support item stack of the character your engine accepts with this scroll
  on this target, each with its chance; an empty list when none fits. The target's own `successChancePercent` is the
  chance without a support item. Compute it in the same load of the character as the targets: for each target, run your
  engine's pre-attempt check and chance calculation with each support item stack the character holds. A headless
  client that cannot tell the chances sends `null`.
- **`AttributeEnchantEntry` carries `nextPower`**, required: the power after one successful attempt with this stone,
  `power < nextPower <= maxPower`. Take it from the step your engine adds on success for this item and current power.
  Leave out a pair whose next step would cross the cap. Code that builds the entry through `builder()` still
  compiles without `.nextPower(...)` and fails at `build()` with `IllegalArgumentException`.

## nx-gs-adapter-api 0.161.1, nx-gs-gd-sync-core 0.22.0, core 0.68.0: item attribute enchant, attribute stone registry, `AttributeStoneType`

Breaking at source and binary level for code that imports `AttributeItemType` or `ReceivedItem`, or builds
`CharacterSettings`, and on the wire for the attribute item subtypes. The new commands and the new provider are
additive: a host without them answers the commands `UNSUPPORTED_COMMAND` and publishes no attribute stones. Take the
api, gd-sync and core together: gd-sync publishes the new entity, core reads the new keys.

- **`AttributeItemType` is renamed `AttributeStoneType`** (`domain.item`), with the same seven constants and no
  deprecated copy; `AttributeChance.type` and `AttributeLimit.type` are `AttributeStoneType`. Fix the imports and the
  type name. The values on the wire do not change.
- **`ReceivedItem` moves to `domain.item`** from `kafka.commands.item.enchant.model`, fields unchanged, no deprecated
  copy. Fix the imports.
- **`EtcItemType.SCROLL_ENCHANT_ATTR` is replaced by `ATTRIBUTE_STONE` and `CHANGE_ATTR` by `ATTRIBUTE_CHANGE_ITEM`**,
  the old constants removed in this release with no deprecated copy: code that names them fails to compile, and your
  host sends only the new values from this release on. Map your engine's attribute change token to
  `ATTRIBUTE_CHANGE_ITEM` as you mapped it to `CHANGE_ATTR`. The platform keeps reading the old values from game data
  already stored until every game server has restarted on a host of this release; restart them all to finish the move.
- **The `ATTRIBUTE_STONE` subtype of an item template comes only from the attribute stone registry.** New game data
  provider `AttributeStoneProvider` (entity `attributestone`, record `AttributeStone` in the package
  `app.l2nx.gs.adapter.api.kafka.sync.gd.attribute`): the items your engine accepts as attribute stones, each with the
  attribute it carries and its stone type. Build one registry object from your engine's stone table (custom tables
  included) and let the provider and your `ItemTemplateProvider` read the same instance: for an item in the registry
  set `ItemTemplate.etcItemType` to `etcItemType()` of its record, and send `NONE` for an item your engine types as an
  attribute stone but the registry does not hold. Map the stone type with the same mapping you use for
  `gamesettings.attribute.limits`. Register the provider in
  `META-INF/services/app.l2nx.gs.adapter.api.spi.provider.AttributeStoneProvider`; return `null` from `snapshot()`
  until the table is loaded, and build each record on its own, skipping one the constructor rejects with a log line. A
  host without the provider sends no `ATTRIBUTE_STONE`.
- **`CharacterSettings` takes a fourth constructor parameter `itemAttribute`** (`ItemAttributeSettings`: `enabled` and
  the required `attemptFee`; the group is nullable: `null` from a host whose adapter predates it, read as no item
  attribute enchant on this server). Code that calls the constructor adds the argument or switches to the builder,
  which gets `itemAttribute(...)`. A host that publishes the snapshot itself fills the group; one that reads it checks
  for `null`.
- **New commands `EnchantItemAttributeCommand` and `CheckEnchantItemAttributeCommand`** (package
  `kafka.commands.item.attribute`), their results, the refusal vocabulary `EnchantItemAttributeRefusalReason` and the
  stop reasons `AttributeEnchantStopReason`. The enchant runs up to `count` attempts in a row and stops by itself at the
  cap, when the stones or the fee run out, or after `count` attempts.
- **New app settings, off by default:** `app.character.item-attribute.enabled` and
  `app.character.item-attribute.attempt-fee.*` (`enabled`, `item-template-id`, `item-template-count`); see
  [configuration](/adapter/configuration/#app-settings-file). Add them to a copy of `l2nx-app.properties` you maintain.
  A host that runs the commands reads `AppRules.character().itemAttribute()`.

## nx-gs-adapter-api 0.160.0, nx-gs-gd-sync-core 0.21.0, core 0.67.0: enchant registry, `ItemType`, enchant subtypes, fees of app commands

Breaking at source and binary level for code that imports `ItemClass`, `EnchantScrollType` or `EnchantFailureOutcome`,
and on the wire for the enchant item subtypes, and at source level for code that uses `WellKnownSendPlayerMailReasons`,
`WellKnownAcceptMailReasons` or `WellKnownReadMailReasons` (the mail refusal tokens on the wire stay) or imports
`PlayerMailItem`. The new providers are additive. Take the api and gd-sync together: gd-sync 0.21.0
publishes the new entities, and an older gd-sync ignores the providers.

- **`ItemClass` is renamed `ItemType`** (`domain.item`), with the same constants `WEAPON`, `ARMOR`, `ETC` and no
  deprecated copy. `ItemTemplate.type` is an `ItemType`. Fix the imports and the type name.
- **`EnchantScrollType` and `EnchantFailureOutcome` move to `domain.item`** from
  `kafka.commands.item.enchant.model`. Fix the imports. `EnchantScrollType` gains `CURSED` (a success lowers the
  enchant level by one); a host without such scrolls never sends it.
- **`ListEnchantTargetsCommand` / `ListEnchantTargetsResult` are renamed `CheckEnchantItemCommand` /
  `CheckEnchantItemResult`**, fields unchanged; the wire type is the class name, so rename your handler registration.
- **New game data providers `EnchantScrollProvider` and `EnchantSupportItemProvider`** (entities `enchantscroll` and
  `enchantsupportitem`, records `EnchantScroll` and `EnchantSupportItem` in the package
  `app.l2nx.gs.adapter.api.kafka.sync.gd.enchant`): the enchant scrolls and enchant support items your engine accepts
  in the enchant window, with the item type and grade each enchants, the enchant levels it accepts and, for a scroll,
  its type, failure outcome and step. Register them in
  `META-INF/services/app.l2nx.gs.adapter.api.spi.provider.EnchantScrollProvider` and
  `META-INF/services/app.l2nx.gs.adapter.api.spi.provider.EnchantSupportItemProvider`; return `null` from `snapshot()`
  until the registry is loaded. Build each record on its own and skip one the constructor rejects with a log line.
- **New `EtcItemType` constants `ENCHANT_SCROLL_WEAPON`, `ENCHANT_SCROLL_ARMOR`, `ENCHANT_SUPPORT_ITEM_WEAPON`,
  `ENCHANT_SUPPORT_ITEM_ARMOR`.** They replace the engine's enchant tokens. The eight old constants
  (`SCROLL_ENCHANT_WEAPON`, `SCROLL_ENCHANT_ARMOR`, `BLESS_SCROLL_ENCHANT_WEAPON`, `BLESS_SCROLL_ENCHANT_ARMOR`,
  `ANCIENT_CRYSTAL_ENCHANT_WEAPON`, `ANCIENT_CRYSTAL_ENCHANT_ARMOR`, `SCROLL_INC_ENCHANT_PROP_WEAPON`,
  `SCROLL_INC_ENCHANT_PROP_ARMOR`) are removed in this release, with no deprecated copy: code that names them fails to
  compile, and your host sends only the new values from this release on. `SCROLL_ENCHANT_ATTR` is unchanged.
- **The enchant subtype of an item template comes only from the registry.** Build one registry object from your
  engine's enchant registry and let the two new providers and your `ItemTemplateProvider` read the same instance. For
  an item in the registry, set `ItemTemplate.etcItemType` to `etcItemType()` of its `EnchantScroll` or
  `EnchantSupportItem` record; never compute an `ENCHANT_*` value elsewhere. An item your engine types as enchant
  material but the registry does not hold is not one on your server: send `SCROLL` for an enchant scroll token and
  `NONE` for an enchant chance increase token. A host without the registry providers sends no `ENCHANT_*` value and
  demotes the same way.
- Fill the scroll's failure outcome with the same mapping your enchant command uses for
  `CheckEnchantItemResult.failureOutcome`. `targetGrade` is a required `ItemGrade`: the main grade your engine checks (`S` also
  covers `S80` and `S84`), `NONE` for ungraded items only. `minEnchantLevel` and `maxEnchantLevel` are inclusive: if your
  engine requires the target to be strictly below its maximum, send that maximum minus one, and `null` for no cap.
  `EnchantSupportItem.baseChanceBonusPercent` is a percent of the scroll's base chance, not percentage points. See
  [nx-gs-adapter-api](/adapter/modules/nx-gs-adapter-api/).
- **Fees of app commands** (take core 0.67.0 with the api: it reads the new keys). New app settings, off by default:
  `app.character.item-enchant.attempt-fee.*`, `app.mail.send-fee.*`, `app.mail.accept-fee.*`, each
  `enabled`, `item-template-id` and `item-template-count`; see [configuration](/adapter/configuration/#app-settings-file). Add them
  to a copy of `l2nx-app.properties` you maintain. A host that charges them reads `FeeRules` from
  `AppRules.character().itemEnchant().attemptFee()` and `AppRules.mail()` and refuses with the new reason
  `INSUFFICIENT_FEE` (`EnchantItemRefusalReason`, `SendPlayerMailRefusalReason`, `AcceptMailRefusalReason`) with the
  extensions `itemTemplateId` and `itemTemplateCount`. It validates the fee item itself: an item it does not know or
  that is not stackable refuses the paid command with `FEATURE_DISABLED` (new in both mail reasons) and logs an error
  once per rules version; see
  [nx-gs-adapter-api](/adapter/modules/nx-gs-adapter-api/#fees-of-app-commands). A host that does not charge them
  needs nothing but the keys staying off.
- **The mail refusal reasons are enums.** `WellKnownSendPlayerMailReasons` is replaced by `SendPlayerMailRefusalReason`
  (reasons) and `SendPlayerMailRefusal` (extension keys), `WellKnownAcceptMailReasons` by `AcceptMailRefusalReason` and
  `AcceptMailRefusal` (the `EXT_*` keys lose their prefix: `EXT_REQUIRED_ADENA` is `AcceptMailRefusal.REQUIRED_ADENA`),
  `WellKnownReadMailReasons` by `ReadMailRefusalReason` and `ReadMailRefusal`.
  The tokens on the wire are the same: a host puts `reason.name()` in `extensions.reason`, a reader compares with
  `name()` and still tolerates a token it does not know. No deprecated copy.
- **`PlayerMailItem` moves to `kafka.commands.mail.model`** from `kafka.commands.mail`, fields unchanged, no deprecated
  copy. Fix the imports.
- **`ItemEnchantSettings` takes `attemptFee` and `AppSettings` takes `mail`** (`FeeSettings`, `AppMailSettings`; both
  nullable: `null` from a host whose adapter predates the fees, read as no fee). Code that calls these constructors adds
  the argument or switches to the builders. A host that publishes the snapshot itself fills them; one that reads it
  checks for `null`.

## db-migrations 0.10.1, db-migrator-liquibase5 0.2.3: `result_sequence` added by hand is accepted

Take both together. db-migrations 0.10.1 adds `sqlCheck` preconditions, which only db-migrator-liquibase5 0.2.3
allows: with an older migrator the schema migration fails at start and names the changeset.

- **The `l2nx_offline_sessions.result_sequence` column may already exist.** A host that took core 0.65.0 without
  db-migrations 0.10.0 fails every session close on the missing column; an operator can add it by hand at once
  (`ALTER TABLE l2nx_offline_sessions ADD COLUMN result_sequence INT NULL, ADD CONSTRAINT
  ck_l2nx_offline_sessions_result_sequence CHECK (result_sequence >= 1)`), and the next start marks the changeset run.
- **On PostgreSQL the changeset is `0024-offline-sessions-result-sequence-postgresql`**; `0023` now applies to MariaDB
  and MySQL only.
- **db-migrator-liquibase5 no longer brings `nx-gs-adapter-api`.** Declare api yourself at the version of your
  `nx-gs-adapter-core` (a host implementing any SPI already does).

## nx-gs-adapter-api 0.159.1, core 0.66.1: item enchant, `NO_HEADLESS_SESSION`

Breaking at source for code that builds `CharacterSettings`, and on the wire for a host that sends or reads the teleport
and auto hunt refusal `NOT_IN_GAME`. The new commands are additive: a host without item enchant answers them
`UNSUPPORTED_COMMAND`.

- **`NOT_IN_GAME` is renamed `NO_HEADLESS_SESSION`** in `TeleportRefusalReason` and `AutoHuntRefusalReason`, with no
  deprecated copy. A headless host sends the new token; code that matches the old constant name fails to compile, and a
  consumer that reads the reason from an older host meets `NOT_IN_GAME` until that host updates.
- **`CharacterSettings` takes a third constructor parameter `itemEnchant`** (`ItemEnchantSettings`, nullable: `null`
  from a host whose adapter predates the group, read as no item enchant on this server). Code that calls the
  constructor adds the argument or switches to the builder, which gets `itemEnchant(...)`. A host that publishes the
  snapshot itself fills the group; one that reads it checks for `null`.
- **New commands `EnchantItemCommand` and `ListEnchantTargetsCommand`**, their results and the refusal vocabulary
  `EnchantItemRefusalReason`; see [nx-gs-adapter-api](/adapter/modules/nx-gs-adapter-api/#enchanting-an-item).
- **New app setting `app.character.item-enchant.enabled`** (default `false`); see
  [configuration](/adapter/configuration/#app-settings-file). The adapter's own `l2nx-app.properties` template gets the
  key: add it to a copy you maintain.

## nx-gs-adapter-api 0.158.0, core 0.65.0, db-migrations 0.10.0: results of a running session, auto hunt

Breaking for a host that sets `result` on a session end or runs app sessions. Take api, core and db-migrations
together, and only after the platform reads checkpoints: from this release the end carries the last block of a
session, not the whole session.

- **New event `SessionResultCheckpointEvent`** (family `character`, keyed by `characterId`): what a running session
  accrued since its previous block, numbered by `sequence` from 1. Never send a block with no rows.
- **`CharacterPresenceEvent` takes `resultSequence` and `resultActivity`.** `resultSequence` is required whenever you
  set `result` (the constructor throws otherwise): the number of the end's own block: the numbers occupied so far + 1 (a block you
  dropped or failed to send still occupies its number), or `1` if you send no checkpoints. `resultActivity` is the main activity of that block.
- **Send the end with `result` even when nothing accrued since the last block** (empty sections): `result = null`
  means the result is unknown.
- **Cut client sessions yourself.** Every `NxAdapter.sessionResultCheckpointInterval()` (key
  `l2nx.session.result.checkpoint-interval-seconds`, default 300) and on every change of
  `ActivityType.primaryOf(<activities the character runs>)`, take the recorder's block, start it again from empty and
  publish it as a checkpoint.
- **App sessions:** override the new `default` `OfflineSessionHost.cutSessionResult(session)`; swap the session's
  recorder for an empty one without hopping to the game thread. `takeSessionResult` now returns only what accrued
  since the last cut. A host that does not override `cutSessionResult` keeps working with no checkpoints.
- **`SessionResultExperience` takes `process`:** experience or SP that no `ExperienceSource` explains goes with
  `source = null` and the raw token in `process`.
- db-migrations adds the column `result_sequence` to `l2nx_offline_sessions` (changeset
  `0023-offline-sessions-result-sequence`).

## nx-gs-adapter-api 0.157.0, core 0.64.0: NPC deaths and respawns, party and command channel snapshots

Breaking for a host that publishes boss kills or respawns, or builds `CharacterSnapshot` with a party or a command
channel. Take the api and core together: core 0.64.0 registers the new event types, and an older core on the new api
publishes no events at all.

- **The `raid` events are replaced by the family `npc`** (package `kafka.events.npc`, see
  [nx-gs-adapter-api](/adapter/modules/nx-gs-adapter-api/#npc-deaths-and-respawns)). Publish only the new events from
  this release on.
- **`RaidKillEvent` becomes `NpcDeathEvent`:** `bossNpcId` → `npcTemplateId`, `instanceId` → `reflectionId`,
  `lastHit` → `killerType` + `killer` / `killerNpcTemplateId`, `RaidActor` → `CharacterSnapshot` in
  `NpcDeathParticipant` / `dropOwner`, `damageDealt` → `damage` (only the damage the game counted toward
  drop-protection), `RaidDropItem` → `NpcDeathDrop` (`count` → `itemTemplateCount`); the NPC position `x`, `y`, `z` is new; `bossName`, `bossLevel`
  and `metadata` are removed. `participants`, `dropOwner` and `drops` are `null` when the source does not know them,
  empty when there are none.
- **`BossRespawnSnapshotEvent` becomes `NpcRespawnSnapshotEvent`:** `bosses` → `npcs` (required), `npcId` →
  `npcTemplateId`, lowercase status strings → `NpcRespawnStatus` (`ALIVE`, `IN_COMBAT`, `DEAD`), `schedule`
  (`RecurringSchedule`) → `respawn` (`NpcRespawnRule`: weekly slots → `schedule` RRULE lines, `jitterMinutes` →
  `window`, a respawn after death → `delay`); `windowStartAt` is new; `level` and `metadata` are removed.
  `WellKnownBossStatuses` is gone.
- **`CharacterSnapshot.partyId` / `commandChannelId` become `party` / `commandChannel`**: `PartySnapshot` (`partyId`,
  `leaderCharacterId`) and `CommandChannelSnapshot` (`commandChannelId`, `leaderCharacterId`). The id stays the host's
  group UUID; the leader is the group's leader at the moment of the event, `null` when unknown.
- **`KillerType` lives in `domain.world`** and is shared by both death events; its constants do not change.

## nx-gs-adapter-api 0.156.0: clan division part references

Breaking for a host with clan divisions; a host without them needs no change.

- **`ClanDivisionPartType` moved** to package `domain.clan.division`: update the import.
- **`ClanDivisionPart` gets `castleIds` and `npcIds`**: the castles of a `SIEGE` part and the bosses a shared boss list
  (`npcId = null`) covers; empty elsewhere. **`ClanDivisionClan.missing` holds `ClanDivisionPartKey`** (`type` +
  `npcId`) instead of whole parts.
- **`ChangeClanDivisionsCommand.add` / `remove` are lists of `ClanDivisionPartRef`** (division `code` plus part key)
  instead of division codes: apply exactly the parts named. `ChangeClanDivisionsResult.divisionCodes` is replaced by
  `parts`, every part the clan holds after the change.
- **No combination rule on the host:** `DIVISION_CONFLICT` and `ClanDivisionRefusal.CONFLICTS` are removed. The host
  checks only existence: `UNKNOWN_DIVISION` or the new `UNKNOWN_PART`, both `VALIDATION_FAILED`, with the first
  offending reference under `ClanDivisionRefusal.PART`. See [nx-gs-adapter-api](/adapter/modules/nx-gs-adapter-api/#clan-divisions).

## nx-gs-adapter-api 0.155.0: teleport, cast, optional `appSession`

Breaking at source for code that builds `CharacterRuntimeDto` or reads `AppSettings` itself; a host that only sends and
receives the existing wire needs nothing else, and one without teleport answers the new commands `UNSUPPORTED_COMMAND`.

- **`CharacterRuntimeDto` takes a new last constructor parameter `cast`** (`CharacterCast`, `null` when the host does
  not report casts). Code that calls the canonical constructor (providers, tests) adds the argument; the builder gets
  `cast(...)`.
- **`AppSettings.appSession` is nullable.** `null` means the host runs no app sessions. Code that reads
  `getAppSession()` of a received snapshot checks for `null`. See
  [configuration](/adapter/configuration/#app-settings-file).
- **New commands `TeleportCharacterCommand` and `CancelTeleportCommand`, and the entity `teleportbookmarks`**
  (`TeleportBookmarksDbDto`); see [nx-gs-adapter-api](/adapter/modules/nx-gs-adapter-api/#teleporting-a-character).

## nx-gs-adapter-api 0.154.0: clan division parts

Breaking for a host that publishes `ClanDivisionSnapshotEvent`; a host without clan divisions needs no change.

- **`ClanDivisionSnapshotEntry.clanIds` is replaced** by `parts` (what the division is made of: `ClanDivisionPart`
  with `type` `SIEGE`, `EPIC_BOSS` or `RAID_BOSS` and the boss `npcId` where the host keeps a list per boss) and
  `clans` (`ClanDivisionClan`: every clan holding at least one part, with the parts it misses). List a clan that holds
  only some parts too: an empty `missing` is a member. See [nx-gs-adapter-api](/adapter/modules/nx-gs-adapter-api/#clan-divisions).
- Joining a division a clan holds partly must write the missing parts: `ChangeClanDivisionsCommand` repairs it.

## nx-gs-adapter-api 0.153.0, core 0.63.0: clan divisions

Additive: a host without clan divisions needs no change.

- **New event `ClanDivisionSnapshotEvent`** and **new command `ChangeClanDivisionsCommand`** (packages
  `kafka.events.clan.division` and `kafka.commands.clan.division`); see [nx-gs-adapter-api](/adapter/modules/nx-gs-adapter-api/#clan-divisions).
- Take the api and core together: core 0.63.0 registers the event type, and an older core does not publish it.

## nx-gs-adapter-api 0.152.0, nx-gs-gd-sync-core 0.20.0: places catalog

Additive: a host without a places catalog needs no change.

- **New game data provider `LocationProvider`** (entity `location`, records `Location` in the package
  `app.l2nx.gs.adapter.api.kafka.sync.gd.location`): the places of the world (lands, towns, hunting grounds, dungeon
  floors, castles) with their tree, levels, marker, localized texts and polygon shape. Optional: a server without one
  registers none. A host that implements it registers it in
  `META-INF/services/app.l2nx.gs.adapter.api.spi.provider.LocationProvider` and returns `null` from `snapshot()` until
  its data is loaded.
- **No ids.** A place is identified by its `sourceKeys` and its parent by any key of the parent; the platform keeps
  its own ids stable by matching the keys against the previous snapshot. The snapshot is the whole set of places: a
  place missing from it is removed, and an empty collection deletes all of them, as for every game data provider.
- Take the api and gd-sync together: gd-sync 0.20.0 publishes the entity, and an older gd-sync ignores the provider.

## nx-gs-adapter-api 0.150.1, core 0.62.1: clan composition, residence snapshots, clan log

- **Breaking (source, binary and wire).** Clan sync carries the whole clan, and the castle snapshot carries its siege
  as one value. Old members are removed in the same release, with no `@Deprecated` copy. The host switches to the new
  form in one release and sends only that form; core ships together with the api.
- **Clan sync.** `ClanDbDto` carries the clan's composition: `members` (`ClanMemberDbDto`: character id, name, the
  subunit as `ClanSubunitType`), `subunits` (`ClanSubunitDbDto`, never `MAIN`), `membersComplete`,
  `leftCharacterIds` and `reputation`. A host knows every member: it sends the full list with `membersComplete = true`
  and no `leftCharacterIds`. Renamed: `icon` becomes `crest`, `allyId` becomes `allianceId`, `leaderId` becomes
  `leaderCharacterId`; `level` is required. `ClanSkillDbDto.id` becomes `skillId`. `name` of a clan and of an alliance
  must not be blank: the constructor rejects it, so a host skips a row without a name instead of sending one.
- **Character sync.** `CharacterDbDto.clanId` is removed: membership travels only in the clan sync. Read the members
  and their subunits as child sources of the clan mapping, so a member joining, leaving or changing subunit emits a
  clan event.
- **Alliance sync.** `AllianceDbDto.icon` becomes `crest`.
- **Castle snapshot.** `CastleSnapshotEntry` moves its siege fields into `siege` (`ResidenceSiege`): `nextSiegeAt`
  becomes `siege.startsAt`, `registrationEndsAt` becomes `siege.registrationEndsAt`, `siegeEndsAt` becomes
  `siege.endsAt`, and `schedule` (`RecurringSchedule`) becomes `siege.schedule`, an RFC 5545 string
  (`DTSTART:<UTC>Z` + `RRULE:...`, UTC, no `TZID`). New: `ownedSince`. A blank residence `name` reads as `null`.
- **`complete` on every residence snapshot.** `CastleSnapshotEvent` takes `complete` after `eventId` in its
  constructor; the builder defaults it to `false`. A host lists every residence of the kind and sets `complete(true)`:
  only a complete snapshot lets the platform remove a residence missing from it.
- **New residence events.** `FortressSnapshotEvent` (family `fortress`) and `ClanHallSnapshotEvent` (family
  `clanhall`) have the same shape as the castle snapshot. A host whose build has fortresses or clan halls publishes
  them; a clan hall not taken by siege has `siege = null`.
- **Clan log.** `ClanLogEvent` (family `clan`, keyed by `clanId`) records a fact in a clan's history; its `type` is a
  `ClanLogType` token and the scalars ride `metadata` under `ClanLogMetadataKey` keys. A fact about two clans (a
  war) is two events, one per clan.
- **Moved and converted types.** `ResidenceType` and `SiegeSide` move from `domain.clan` to `domain.residence`: update
  the imports.
  `WellKnownSiegeOutcomes` becomes the enum `SiegeOutcome`; the wire tokens stay `captured`, `defended`, `draw`, so
  send `SiegeOutcome.CAPTURED.key()` where the host sent `WellKnownSiegeOutcomes.CAPTURED`.

## nx-gs-adapter-api 0.146.0, core 0.61.0, db-migrations 0.9.0: "master account" becomes `user`

- **Breaking (source, binary and wire).** The value was always the command's `initiator.userId`, a platform user id, so
  the contract names it that way. Old members are removed in the same release, with no `@Deprecated` copy:
  `AppSessionStartRequest.masterAccountId` and `OfflineSession.masterAccountId` (getter and builder method too) become
  `userId`; `NxAppSessions.findOpenByMasterAccount` and `findLastStartedByMasterAccount` become `findOpenByUser` and
  `findLastStartedByUser`; the wire token `AlreadyActiveScope.MASTER_ACCOUNT` becomes `USER`.
- **Host code.** Rename the calls, the builder methods and the getters; send `AlreadyActiveScope.USER` where the host
  refused a start for a second open session of the same user.
- **Host tables.** The `nx-gs-db-migrations` changesets `0020`-`0022` run automatically through the adapter's
  migration at start: the column `l2nx_offline_sessions.master_account_id` becomes `user_id` and its two indexes get
  `user` in their names; rows keep their data. Nothing to do in the host beyond keeping `migrateSchema()` in its boot.
  A host that reads the column in its own SQL must rename it in the same release.
- **Settings file.** A host that keeps its own copy of the key `app.phantom.max-per-master-account` renames it to
  `app.phantom.max-per-user`; there is no alias.

## nx-gs-adapter-api 0.145.1, core 0.60.1, db-migrations 0.8.1: `ItemSource.PRIVATE_STORE` becomes `TRADE`

- **Breaking (source, binary and wire).** The item source of a deal in a character's store is renamed from
  `PRIVATE_STORE` to `TRADE`; `PRIVATE_STORE` is removed in the same release, with no `@Deprecated` copy. The direct
  exchange between two characters stays `EXCHANGE`. Upgrade only once every game server already runs the release that
  sends `EXCHANGE` (api 0.142.0), so `TRADE` never means two things at once.
- **Host code.** Record a store deal with `ItemSource.TRADE` in the session result.
- **Host tables.** The `nx-gs-db-migrations` changeset `0019` runs automatically through the adapter's migration at
  start: the item `source` `PRIVATE_STORE` in the stored session results of `l2nx_offline_sessions` becomes `TRADE`.
  Nothing to do in the host beyond keeping `migrateSchema()` in its boot.

## nx-gs-adapter-api 0.142.0, core 0.59.0, db-sync 0.16.0, gd-sync 0.19.0, db-migrations 0.7.0: chronicle-agnostic contract

- **Breaking (source, binary and wire).** The character contract no longer assumes one game line: classes and races
  cover every chronicle, a class is a `CharacterClassRef` everywhere, and several vocabularies are renamed to the
  platform canon. Old members are removed in the same release, with no `@Deprecated` copy. The host switches to the
  new form in one release and sends only that form; the adapter modules above ship together with the api.
- **App settings keys.** `app.session.private-store.enabled` and `app.session.private-store.start-cooldown-minutes`
  become `app.session.trade.enabled` and `app.session.trade.start-cooldown-minutes`. **A file with an old key is
  rejected whole**, and then every app session type stays off: ship the renamed `l2nx-app.properties` together with
  the upgrade. In `AppRules` the group `privateStore()` becomes `trade()`; the settings snapshot field `privateStore`
  becomes `trade`, and `PrivateStoreSessionSettings` / `PrivateStoreSessionRules` become `TradeSessionSettings` /
  `TradeSessionRules`.
- **Class on every class carrier.** A character's class is a `CharacterClassRef` (`clazz` + `tier`), not a bare
  `CharacterClass` token or a host class id. On the wire a token string becomes an object: `"WARG"` becomes
  `{"clazz": "WARG", "tier": "SECOND"}`. This covers `CharacterDbDto.classId` / `baseClassId`, `CharacterClassDbDto`,
  `CharacterRuntimeDto.classId`, `ChangeCharacterClassCommand.clazz`, `ChangeCharacterClassResult`, `SkillLearn.clazz`,
  `GearScoreContribution.classIds`, `ClassTemplate` (identity ref + `race`, `parentClazz` as a ref) and the olympiad
  and hero events (`clazz`, `opponentClazz`; their host `classId` / `opponentClassId` are removed). The
  `classtemplate` envelope `pk` is no longer the class ordinal: it packs the token, tier and race.
- **New values.** `CharacterClass` covers the classes of every chronicle, `CharacterClassTier` gains `FOURTH`, and
  `CharacterRace` gains `ERTHEIA`, `SYLPH` and `HIGH_ELF`. `SessionSource` and `AdapterType` gain `HEADLESS`.
  A consumer with an exhaustive `switch` over these enums adds the new constants.
- **Renamed vocabularies.**

  | Type                      | Old                                                                  | New                                                                                              |
  | ------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
  | `LogoutReason`            | `OFFLINE_PRIVATE_STORE`                                              | `OFFLINE`                                                                                        |
  | `LogoutReason`            | `APP_TIME_UP`, `APP_STOPPED`, `APP_STOPPED_BEFORE_RESTORE`           | `TIME_UP`, `STOPPED`, `STOPPED_BEFORE_RESTORE`                                                   |
  | `LogoutReason`            | `APP_LOGIN`                                                          | `CLIENT_LOGIN`                                                                                   |
  | `LogoutReason`            | the other `APP_*` reasons (`APP_OUT_OF_BAIT`, `APP_NO_ROD`, ...)     | the same name without `APP_`; `APP_SOLD_OUT` merges into `SOLD_OUT`                              |
  | `ActivityType`            | `PRIVATE_STORE`, `OFFLINE_PRIVATE_STORE`                             | `TRADE`, `OFFLINE_TRADE`                                                                         |
  | `ActivityType`            | `AUTOFARMING`, `AUTOMACRO`; `READING` is removed                     | `AUTO_HUNT`, `AUTO_MACRO`; new `OFFLINE_AUTO_HUNT`                                               |
  | `ServerOnlineBucket`      | `OFFLINE_PRIVATE_STORE`                                              | `OFFLINE_TRADE`                                                                                  |
  | `AppSessionRefusalReason` | `IN_PRIVATE_STORE`, `KARMA`                                          | `IN_TRADE`, `NEGATIVE_REPUTATION`                                                                |
  | `PremiumService`          | the `WellKnownServices` constants (`KARMA_RECOVER`, `karma_recover`) | the enum `PremiumService` (`REPUTATION_RECOVER`, `reputation_recover`)                           |
  | `SkillEffectType`         | `MODIFY_KARMA`                                                       | `MODIFY_REPUTATION`, a delta with the reputation sign: an effect that adds N karma is sent as -N |
  | `ItemSource`              | `TRADE`                                                              | `EXCHANGE` (`PRIVATE_STORE` stays for now)                                                       |

  The usage metadata key `lots` now applies to `TRADE` and `OFFLINE_TRADE` rows. Replace the old names in host code
  and in stored or consumed data that carries them.

- **Reputation and intention.** `CharacterDbDto.karma` becomes `reputation`, signed: a HighFive host sends `-karma`.
  `CharacterRuntimeDto.aiStatus` (a free token) becomes `intention` (the enum `Intention`: `IDLE`, `ACTIVE`, `SIT`,
  `ATTACK`, `CAST`, `MOVE_TO`, `FOLLOW`, `PICK_UP`, `INTERACT`); a token the enum lacks is `null`.
- **Typed locks.** `CharacterLockDbDto.lockType`, `UpsertCharacterLockCommand.lockType` and
  `CharacterLockState.lockType` are `CharacterLockType` (`IP`, `HWID`, `ITEM`) instead of a string.
- **Long character ids.** Every character id of the api is a `long` (revive, class change, offline fishing, app
  store sessions and trade commands, `AppSessionCheckResult.blockedByCharacterId`,
  `CharacterActivityUsagesDto.characterId`, the app-session SPI). On the wire it is a JSON number either way.
- **Death event.** `CharacterDeathEvent` is sent for every death, not only unattended ones, and carries typed fields
  instead of the `metadata` map: `character` (a `CharacterSnapshot`; the partition key is `character.characterId`),
  `killerType` (`CHARACTER`, `NPC`, `SELF`, or `null` for a death that cannot be attributed), `killer` (a
  `CharacterSnapshot`, only with `CHARACTER`), `killerNpcId` (only with `NPC`), `pvpKillType` (`PVP`, `PK`) and
  `pvpKillContext` (`OPEN_WORLD`, `SIEGE`, `OLYMPIAD`, `DUEL`, `PVP_ZONE`, `EVENT`) with a killer character, and
  `activity` (`AUTO_HUNT`, `AUTO_MACRO`) instead of the `farm_mode` metadata. Removed: `metadata`,
  `WellKnownDeathMetadata`, `WellKnownKillerTypes`, `WellKnownFarmModes`; the new types are `CharacterSnapshot`,
  `ClanSnapshot` and `AllianceSnapshot` in `domain`.
- **Heartbeat.** `HeartbeatEvent.adapterType` (`AdapterType`: `GAME_SERVER`, `HEADLESS`) is required; the core sends
  `GAME_SERVER`. `enabledModules` is optional on the wire.
- **Removed constant holders.** `WellKnownAiStatuses`, `WellKnownCharacterLockTypes`, `WellKnownDeathMetadata`,
  `WellKnownFarmModes`, `WellKnownKillerTypes` and `WellKnownServices` are gone; use the enums above.
- **Host tables.** The `nx-gs-db-migrations` changesets `0015`-`0018` run automatically through the adapter's
  migration at start: character ids in `l2nx_offline_sessions` and `l2nx_command_receipts` become `bigint`, the stored
  `activity` and `end_reason` values of `l2nx_offline_sessions` are rewritten to the new names and get a `CHECK`, and
  the item `source` `TRADE` in the stored session result becomes `EXCHANGE`. Stored class-change receipts are not
  converted. Nothing to do in the host beyond keeping `migrateSchema()` in its boot.

## nx-gs-adapter-api 0.141.0: `Stat` attack-family constants renamed

- **Breaking (source, binary and wire).** In the `Stat` enum `ATK_SPD`, `ATK_RANGE` and `ATK_ANGLE` are renamed to
  `P_ATK_SPD`, `P_ATK_RANGE` and `P_ATK_ANGLE`. Replace the old names in host code, and in stored or consumed data
  that carries the constant name (stat maps keyed by `Stat`); a consumer that still sends or expects the old names
  fails to resolve them.
- New: `P_ATK_RADIUS` and `P_ATK_DIRECTION`.

## nx-gs-adapter-api 0.140.0, nx-gs-adapter-core 0.58.0: grouped app settings, `app.session.*` and `app.character.*` keys, `ChangeCharacterClassCommand`

- **Breaking (source, binary, wire and file).** The keys of the [app settings file](/adapter/configuration/#app-settings-file)
  follow `app.<domain>.<feature>.<field>`, and `AppRules` and the published settings snapshot follow the same groups.
  Rename the keys in `l2nx-app.properties`:

  | Old key                                                                                                                                            | New key                                          |
  | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
  | `app.session.recent-logout-minutes`                                                                                                                | `app.session.recently-left-game-minutes`         |
  | `app.fishing.*` (`enabled`, `start-cooldown-minutes`, `min-duration-minutes`, `max-duration-minutes`, `float-distance`, `spot-order`, `spot-pool`) | `app.session.fishing.*`                          |
  | `app.private-store.*` (`enabled`, `start-cooldown-minutes`)                                                                                        | `app.session.private-store.*`                    |
  | `app.phantom.title.*` (`text`, `color`)                                                                                                            | `app.session.phantom.title.*`                    |
  | `app.restore.*` (`batch-size`, `batch-pause-millis`)                                                                                               | `app.session.restore.*`                          |
  | `app.history.retention-days`                                                                                                                       | `app.session.history.retention-days`             |
  | `app.shutdown.result-millis-per-session`                                                                                                           | `app.session.shutdown.result-millis-per-session` |
  | `app.revive.*` (`enabled`, `town.mode`, `town.spot-pool`)                                                                                          | `app.character.revive.*`                         |

  `app.session.restart-window-minutes`, `app.session.return-threshold-minutes` and `app.chat.*` keep their names. The
  new key `app.character.class-change.enabled` (default `false`) switches on `ChangeCharacterClassCommand`.

- **A file with an old key is rejected whole**, and then every app feature stays off. Ship the renamed file together
  with the upgrade: the core and the file change in the same restart.
- **Revive is off by default now.** `app.character.revive.enabled` defaults to `false` (it was `true`). A server that
  offers revive sets `app.character.revive.enabled=true` explicitly.
- **`AppRules` is grouped.** Read `appSession()` (`recentlyLeftGameMinutes()`, `restartWindowMinutes()`,
  `returnThresholdMinutes()` and the groups `phantom()`, `fishing()`, `privateStore()`, `restore()`, `shutdown()`,
  `history()`), `character()` (`revive()`, `classChange()`) and `chat()` instead of the flat getters with a feature
  prefix: `fishingMinDurationMinutes()` becomes `appSession().fishing().minDurationMinutes()`, `reviveEnabled()`
  becomes `character().revive().enabled()`, `chatEnabled()` becomes `chat().enabled()`. `sessionTypeEnabled(...)`,
  `SESSION_TYPES` and `needsSpotPool` are removed: check the `enabled()` of the group of the session type you start
  (for example `appSession().fishing().enabled()`). `AppSessionTypeSettings` is removed from the settings snapshot.
- **Wire consumers.** The `APP` settings snapshot is grouped: `appSession` (with the `fishing` and `privateStore`
  groups and the shared values), `character` (`revive`, `classChange`) and `chat`; the flat fields at the root and the
  `sessionTypes` list are gone. A consumer that reads the old shape has to switch in the same release.
- New: `ChangeCharacterClassCommand`, `ChangeCharacterClassResult`, `ClassChangeRefusalReason`. A host that does not
  register a handler replies as for any unknown command.

## nx-gs-adapter-api 0.139.0, gd-sync 0.18.0: `ItemSkillType`, `SoulCrystal`, reduced consumption stats

- **Breaking (source, binary and wire).** `ItemOptionTrigger` is removed. The skills of an item template and of an
  item option share one vocabulary, `ItemSkillType` (`domain.item`): `EQUIPPED`, `EQUIPPED_ENCHANT`,
  `EQUIPPED_BLESSED`, `ON_EQUIP`, `ON_UNEQUIP`, `ON_USE`, `ON_PHYSICAL_HIT`, `ON_NORMAL_ATTACK_CRITICAL_HIT`,
  `ON_MAGIC_SKILL_CAST`. A constant without a prefix is a skill held while its condition lasts; a constant with `ON_`
  is a one-time cast on that event.
- `ItemSkillRef`: `type` is an `ItemSkillType` instead of an open string, and the engine token moves to the new
  required `typeRaw`. New `minEnchantLevel` is set exactly for `EQUIPPED_ENCHANT`; `chancePercent` (`[0, 100]`) is set
  exactly for the chance events `ON_PHYSICAL_HIT`, `ON_NORMAL_ATTACK_CRITICAL_HIT` and `ON_MAGIC_SKILL_CAST`.
- `ItemOptionSkill`: `trigger` is replaced by `type` and the required `typeRaw`. `ATTACK` becomes `ON_PHYSICAL_HIT`,
  `MAGIC` becomes `ON_MAGIC_SKILL_CAST`, `CRITICAL` becomes `ON_NORMAL_ATTACK_CRITICAL_HIT`, a granted skill without a
  trigger becomes `EQUIPPED`. An option cannot be `EQUIPPED_ENCHANT`: it has no field for the threshold.
- Set `type` only when the engine token means exactly that constant; otherwise leave it `null` and keep the token in
  `typeRaw`. `typeRaw` is never empty: where the engine has no token, it is the name of the engine construct the type
  comes from. The builders reject a broken pairing of a known type (a held skill with a chance, `EQUIPPED_ENCHANT`
  without a threshold); the constructors reject only an empty `typeRaw` and a chance out of range. Build every item and
  option on its own and skip a rejected one with a log line, never the whole snapshot.
- **Breaking (source, binary and wire).** `SoulCrystalTemplate` and `SoulCrystalTemplateProvider` become `SoulCrystal`
  (package `kafka.sync.gd.soulcrystal`) and `SoulCrystalProvider`; `id` becomes `itemTemplateId`, and the entity name is
  `soulcrystal`. `snapshot()` returns `null` until the data is loaded and an empty collection only when the build has
  no soul crystals.
- `Stat` gets `REDUCED_SOULSHOT_COUNT`, `REDUCED_SOULSHOT_CHANCE`, `REDUCED_MP_CONSUME_COUNT` and
  `REDUCED_MP_CONSUME_CHANCE`, keys of the item template's `stats`: when the weapon property procs on an attack
  (chance in percent), the weapon spends `count` soulshots or MP instead of its normal amount. Split the engine's
  chance and count pair into the two keys and send both or neither; a weapon without the property carries neither,
  never `0`.
- What to do: take api 0.139.0 and gd-sync 0.18.0 together (gd-sync 0.17 refers to the removed provider), map the
  engine tokens into `ItemSkillType` with `typeRaw` beside them, rename the provider and its
  `META-INF/services/app.l2nx.gs.adapter.api.spi.provider.SoulCrystalProvider` file, and send the reduced consumption
  keys. Until a game server restarts on the new host release, the platform keeps its item options and soul crystals as
  of their last accepted snapshot.

## nx-gs-adapter-api 0.138.0: no `FishingLimits` builder

- **Breaking (source and binary).** `FishingLimits` has no builder: a limit left unset read as "off". Use the
  constructor.
- An invalid `blockedByCharacterId` of `AppSessionCheckResult` is read as `null` instead of failing the result.

## nx-gs-adapter-api 0.137.0 and 0.137.1: `blockedByCharacterId`, the `fishing` settings group

- `AppSessionCheckResult` and the extensions of a refused app-session command get `blockedByCharacterId`: the character
  that holds the slot. `GameSettings` gets the nullable `fishing` group with the effective fishing limits.
- **Breaking (source and binary).** The constructors of `AppSessionCheckResult` and `GameSettings` take one more
  argument. Build them through `builder()`.

## nx-gs-adapter-api 0.135.0, db-sync 0.15.2: the former ban names are gone

- **Breaking (source, binary and wire).** Removed: `targetType` / `targetValue` / `targetName` and `reason` of
  `BanCommand`, `UnbanCommand` and `BanDbDto`, `removedBans` of `UnbanResult`, and `WellKnownBanTargetTypes` with its
  `HARD`. Only `subjectType` / `subjectValue` / `subjectName`, `publicReason` and `unbannedBans` travel on the wire.
- A host needs api 0.134.0 or newer to read a command of the platform, which no longer writes the former names.
- What to do: move to the new names, and drop the `HARD` branch of the ban handlers: `HARD` is an unknown
  `subjectType`, answered with `VALIDATION_FAILED`.

## nx-gs-adapter-api 0.134.0, db-sync 0.15.1: `publicReason`

- `BanCommand` and `BanDbDto` get `publicReason`: the ban reason a player sees. `reason` is `@Deprecated` and still
  works; a later release removes it together with `target*`.
- Both names travel on the wire: a reader takes `publicReason`, otherwise `reason`; a builder setter of either name
  writes both. A host and a platform of either version understand each other.
- **Breaking (source and binary).** The JSON-binding constructors of both classes take one more argument. Build them
  through `builder()`.
- What to do: move to `getPublicReason()` and `publicReason(...)`.

## nx-gs-adapter-api 0.133.0, db-sync 0.15.0: ban subjects (`subject*`), `unbannedBans`, a login ban by IP or HWID kicks

- **New fields.** `BanCommand`, `UnbanCommand` and `BanDbDto` get `subjectType` / `subjectValue` (`BanDbDto` also
  `subjectName`) with the vocabulary `WellKnownBanSubjectTypes`: `CHARACTER`, `ACCOUNT`, `IP`, `HWID`. `UnbanResult` gets
  `unbannedBans`. `targetType` / `targetValue` / `targetName`, `removedBans`, `WellKnownBanTargetTypes` and its `HARD` are
  `@Deprecated` and still work; a later release removes them and gets its own section here.
- Both names travel on the wire. A reader takes one pair as a whole: `subject*` when `subjectType` is set, otherwise
  `target*`; the same goes for `unbannedBans` and `removedBans`. A getter of either name answers from that pair, and a
  builder setter of either name writes both, so a host on an older build and a platform of either version understand
  each other.
- **Breaking (source and binary).** The positional constructors of `BanCommand`, `UnbanCommand`, `UnbanResult` and
  `BanDbDto` with only the former fields are gone; the one constructor left takes the fields of both names and is meant
  for JSON binding. Build all four through `builder()`.
- **New host rule.** A `GAME_LOGIN` ban whose subject is `IP` or `HWID` disconnects every player connected with that
  value, in addition to refusing the next login. A character in the world without a client (an offline trader) is
  reached by its own `CHARACTER` or `ACCOUNT` ban. A host that does not follow the rule yet enforces such a ban from the next
  login.
- `HARD` stays accepted: a handler keeps expanding it into character, account, IP and HWID bans until it is removed.
- What to do: replace positional constructor calls with the builders, move to the `subject*` names and `unbannedBans`,
  and make the ban handler follow the rule above. Take nx-gs-db-sync-core 0.15.0 with the api: it nulls placeholder IP
  and HWID values under both names.

## nx-gs-adapter-core 0.57.0, nx-gs-adapter-api 0.132.0: a command type is registered once

- **Breaking (behaviour).** `NxCommands.on(...)` throws `IllegalStateException` when the command's simple name is
  already registered: the same class registered twice, or two classes with the same simple name. Before, the last
  registration silently replaced the first. The exception reaches the module's `onConnect`, so the module goes
  `FAILED` unless it catches it. A module that goes `FAILED` in `onConnect` or `start` loses every command handler it
  registered. The fallback `ctx.commands()` of a context without a commands runtime (api 0.132.0) refuses a taken type
  the same way.
- Commands are polled only after every module has connected and started, so a command waiting in the topic is never
  answered as unsupported while handlers are still being registered.
- A host's own command classes, outside the platform catalog, carry a prefix specific to the host in their simple
  name, so they never take the name of a platform command, present or future.
- The commands consumer group is now derived from the commands topic the platform issues. A game server keeps the
  group it had, so its committed position carries over; nothing to do.
- What to do: register each command class once, and rename an own command class whose simple name matches a platform
  command or lacks the host prefix. A host that registers each type once changes nothing.

## nx-gs-adapter-api 0.131.0, db-sync 0.14.0, runtime-sync 0.7.0: full ban rows in `BanResult` and `UnbanResult`, read-time `SyncEvent` timestamps

- **Breaking (wire and source).** `BanResult.banIds` is gone. `BanResult.bans` is required, never empty, and lists every
  ban row the host created, extended or found, the shadow chat ban included; each `BanRecord` is `{source, row}`:
  `source` is a `String` token of the `BanSource` vocabulary (`STANDARD`: `row.id` is the host ban table row id, as on
  the `ban` sync entity; `SHADOW`: `row.id` is the char id, as on the `shadowban` sync entity) and `row` is the
  `BanDbDto` as it stands after the command, the same shape the ban sync stream carries. `BanRecord.id` and
  `BanRecord.expiresAt` are gone: the expiry is `row.expiresAt`.
- **Breaking (wire and source).** `UnbanResult.removedBanIds` and `UnbanResult.removed` are gone.
  `UnbanResult.removedBans` is required and lists the cleared rows as `BanRef` `{source, id}`, `source` a `String`
  token in the same id spaces; empty when nothing matched (the no-op success that `removed = false` used to report).
- `source` is a string so a consumer keeps the whole result when a later host sends a token it does not know yet:
  `BanSource.fromToken` reads such a token as `null`. The builders also take the `BanSource` constant.
- Both results get the required `observedAt`: the host time the rows were observed, after the change was applied (for
  a no-op, when the host found them). The platform orders the reply
  against the ban sync stream by it, so take it from the host clock right after the change, not from the command.
- The constructors reject a missing `bans` / `removedBans` / `observedAt`, an empty `bans`, a list holding `null` and a
  missing or blank `source`.
- Take nx-gs-db-sync-core 0.14.0 and nx-gs-runtime-sync-core 0.7.0 with it: their `SyncEvent.timestampEpochMs` is now
  the host-clock instant the row was read, not the publish time, so the platform can order sync events against
  `observedAt`. The wire form is unchanged and the host changes nothing for them.
- What to do: the ban and unban handlers return every affected row with its source, the shadow chat ban included, and
  stamp `observedAt`. A host on an older build keeps working: the platform reads its replies in the old form until it
  is restarted on the new one.

## nx-gs-adapter-api 0.129.1: ban expiry in `BanResult`, a repeated ban extends

- `BanResult` gets `bans`: the `banIds` rows in the same order, each a `BanRecord` `{id, expiresAt}` with the expiry
  the row carries after the command (`expiresAt` `null` = permanent). The platform reads a missing `bans` as "expiry
  not reported".
- **Breaking (source).** The `BanResult` constructor takes `bans` as a new second parameter; the constructor rejects a
  list whose ids differ from `banIds` and a `banIds` list holding `null`. Code that builds `BanResult` through the builder compiles unchanged.
- New host rule for `BanCommand`: when an active ban of the same target and `banType` exists, extend it to the new term
  and return its id if the new term ends later or is permanent, otherwise return it as is. A term is never shortened;
  only without an active ban does the host create a new row. A repeated command with the same `expiresAt` is then
  idempotent without a key.
- What to do: the ban handler applies the rule above and fills `bans` for every returned row with its effective
  expiry.

## nx-gs-adapter-api 0.128.0, nx-gs-adapter-core 0.56.0: platform announcements through `SendChatMessageCommand`

Up to core 0.55.1 every `OwnerVerified` command needed a `user` initiator, so a chat message the platform sends on its
own behalf (a scheduled announcement, no `senderCharacterId`) was refused with `VALIDATION_FAILED`
(`invalid-initiator`) and never reached the game chat.

- `OwnerVerified` gets the default method `ownerScoped()`: `true` when the command acts for a player's character.
  Only such a command needs `source = user`, and its `initiator.getUserId()` stays the owner, as before.
- `SendChatMessageCommand.ownerScoped()` is `true` only with a `senderCharacterId`. Without one the initiator may be a
  platform service, and `getInitiator().getUserId()` is `null`.
- What to do: take the two modules together. A chat handler that reads `getUserId()` for an announcement (audit, rate
  limits) handles `null`. Every other `OwnerVerified` command is unchanged.

## nx-gs-adapter-api 0.127.0, nx-gs-adapter-core 0.55.0, nx-gs-gd-sync-core 0.17.0: Kafka header names without `Nx-`

The adapter now sends and reads Kafka headers without the `Nx-` prefix. Take the three modules together.

- `Nx-Message-Type` is now `Message-Type`, `Nx-Correlation-Id` is now `Correlation-Id`.
- `Nx-Server-Id` and `Nx-Target-Server-Id` are now one header, `Server-Id`: the source server on every record the
  adapter publishes, the target server on inbound commands. A command without `Server-Id`, or for another server, is
  dropped as before.
- `NxHeaders.NX_SERVER_ID`, `NX_TARGET_SERVER_ID`, `NX_MESSAGE_TYPE` and `NX_CORRELATION_ID` are removed: use
  `NxHeaders.SERVER_ID`, `MESSAGE_TYPE` and `CORRELATION_ID`. Host code that reads or writes these headers itself
  switches to the new constants.
- The platform reads both names and sends both, so game servers can move to the new adapter one at a time.

## nx-gs-adapter-api 0.125.0, nx-gs-adapter-core 0.54.0: `APP_BAIT_LEVEL_MISMATCH`, `APP_NO_ROD`

Additive: a host that sends neither reason needs no change. Take both modules together: the core is what accepts the
new reasons from `NxAppSessions.onActionEnded`.

- New end reason `LogoutReason.APP_BAIT_LEVEL_MISMATCH`: the chosen bait left the hand because the character's level
  left its range. The bait stack is still in the inventory; a stack that is gone stays `APP_OUT_OF_BAIT`.
- New end reason `LogoutReason.APP_NO_ROD`: the rod left the hands, its conditions failed or it is gone.
- `APP_INTERRUPTED` no longer covers lost gear. It means the game stopped the placed character's action: it was moved
  off its spot, the game closed the store, or the action could not resume. A store from the app that the game closed
  ends with it. A host on an older core still sends `APP_INTERRUPTED` for lost gear until it is restarted on the new
  core.
- Core 0.54.0 accepts `APP_TIME_UP` from the host for a session without a plan: an app store whose paid offline time
  ran out. A session with a plan ends by the engine's own timer, and the core refuses `APP_TIME_UP` for it. Older cores
  ignore `APP_TIME_UP` from the host.
- Send a new reason only once the platform accepts it: a new reason reaches the adapter first, then the platform, then
  the host.

## nx-gs-adapter-api 0.124.0, nx-gs-adapter-core 0.53.0, nx-gs-runtime-sync-core 0.6.0, nx-gs-db-migrations 0.6.0: session results, item snapshots, runtime start gate

**Breaking.** Take the four modules together. Switch
the host in the release that takes it.

**You must call `NxAdapter.runtimeSync().hostStarted()`, or runtime sync sends nothing.** Call it once, right after you
publish `ServerStartedEvent`, whether that event went out or is held until the events channel binds. There is no timer
and no fallback: a host that never calls it gets no ticks. Call `NxAppSessions.hostReady()` before it.

- `CharacterPresenceEvent.charId` is now `characterId`, in the builder and on the wire.
- Every `charId` and `*CharId` of the api is now `characterId` and `*CharacterId` (`buyerCharId` to `buyerCharacterId`,
  `targetCharId` to `targetCharacterId`): commands, results, events and `RatingDbDto`. Builder and wire both change.
- `charName` and `targetCharName` are now `characterName` and `targetCharacterName`, in `ChatMessageEvent` and
  `TelegramCharacterLinkCommand`. Builder and wire both change.
- `TransferCharToAccountCommand` is now `TransferCharacterToAccountCommand` and `TelegramCharLinkCommand` is now
  `TelegramCharacterLinkCommand`, with their `*Result` classes. Commands route by simple class name, so
  `Nx-Message-Type` changes too: register the handler under the new class, and a sender of the old name gets
  `UNSUPPORTED_COMMAND`.
- `CharacterPresenceEvent` takes `result` (`SessionResult`), on `online = false` only. A client session sets it through
  the builder; an app session gets it from the engine. `activity` is allowed with `source = CLIENT` for
  `OFFLINE_PRIVATE_STORE` only, the native offline store session.
- `OfflineSessionHost.takeSessionResult(session)` is a new `default` method answering `null`. Override it to report
  results. The engine calls it once after every `removeFromWorld`, including a rolled-back start and a character that
  was never placed, so a recorder you keep by session id can be released there, except when the end races a graceful stop that already kept the block: that end skips the call. It also runs at a graceful
  stop for each session left open.
- `OfflineSession.getCarriedResult()` holds the running block after a graceful stop, on the views `placeInWorld` and
  `startAction` get during a restore. Seed your recorder with it. An empty block means nothing was recorded; `null`
  means the block was lost, and the end will say `partial`.
- A result over `SessionResult.MAX_JSON_BYTES` is dropped and the end goes out without it: fold `uniques` into `items`
  before that.
- New values: `LogoutReason.SOLD_OUT` and `APP_OVERWEIGHT` (`onActionEnded` accepts the latter), and the refusals
  `NO_FISHING_EXPERTISE`, `BAIT_LEVEL_MISMATCH`, `INVENTORY_FULL`, `OVERWEIGHT`. `INVENTORY_FULL` and `OVERWEIGHT` carry
  their numbers, in `CommandProblem.extensions` and in `AppSessionCheckResult`, which requires them through its builder.
  `APP_INVENTORY_FULL` no longer covers weight.
- Item forms carry `ItemSnapshot` in `item` in place of their loose fields, and item commands use `characterId`.
  `BuyLine.attributesForMatch()` is what the buy check compares: an empty map counts as `null`.
- `ConnectContext` gains `runtimeSync()`: build it with the builder.
- New key `app.shutdown.result-millis-per-session` in `l2nx-app.properties`, and a migration that adds a column to the
  adapter's session table, applied at start.

## nx-gs-adapter-api 0.123.0, nx-gs-adapter-core 0.52.0: chat vocabularies as enums, chat settings, whisper delivery

**Breaking (source) for Java code; the wire strings do not change.** The chat constant classes become enums with the
same names on the wire, and three constructors take a new parameter. Switch the host in the release that takes this
api: no message changes shape, so a platform reading the old strings reads the new host as before. With the core
update chat with the app is off by default: a host that publishes game chat and handles `SendChatMessageCommand` sets
`app.chat.enabled=true` in its `l2nx-app.properties` to keep its current behaviour.

Renamed types (no deprecated copy):

| Before                                    | After                                     | Notes                                                                                                                                        |
| ----------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `kafka.events.chat.WellKnownChatChannels` | `kafka.events.chat.model.ChatChannel`     | same constant names; `ChatChannel.unknownToken(rawType)` builds `UNKNOWN_<int>`, `ChatChannel.fromToken` reads a token (`null` when unknown) |
| `kafka.events.chat.ChatMetadataKeys`      | `kafka.events.chat.model.ChatMetadataKey` | the map key is `key()` (`source`, `shadowed`, `rawType`, `serverWide`, `undelivered`), not `name()`                                          |
| `kafka.commands.chat.ChatAudiences`       | `kafka.commands.chat.model.ChatAudience`  | same constant names                                                                                                                          |

`ChatMessageEvent.channel`, `SendChatMessageCommand.channel` and `.audience` stay strings; their builders also take
the enums. Code that put a constant string into `metadata` now writes `ChatMetadataKey.X.key()`.

- **Refusal reasons.** New `SendChatMessageRefusalReason`, written under `SendChatMessageRefusal.REASON`
  (`"reason"`): `CHAT_FORBIDDEN` (`FORBIDDEN`), `NOT_IN_CLAN`, `NOT_IN_ALLIANCE`, `NOT_IN_PARTY` (`INVALID_STATE`),
  `TARGET_NOT_FOUND` (`NOT_FOUND`), `ITEM_NOT_OWNED` (`VALIDATION_FAILED`), and the new `CHAT_DISABLED`,
  `CHANNEL_DISABLED`, `TARGET_OFFLINE` (`INVALID_STATE`). The strings are the ones hosts already send: replace your own
  reason constants with the enum's `name()`.
- **Chat settings.** New `AppRules` members `chatEnabled()`, `chatOnlineSendChannels()` and
  `chatOfflineSendChannels()`, and the keys `app.chat.enabled` (default `false`), `app.chat.online-send-channels`
  (default `CLAN,ALLIANCE,PARTY,WHISPER`) and `app.chat.offline-send-channels` (default `CLAN,ALLIANCE,WHISPER`), see
  [configuration](/adapter/configuration/#app-settings-file). With chat off the host publishes no game chat and refuses
  every send from a character with `CHAT_DISABLED`; a command without `senderCharacterId` (an announcement, a line
  under a staff name) is not chat with the app and still goes out. A send to a channel outside the list for the
  character's current state is refused with `CHANNEL_DISABLED`; the host picks the list by whether the character is in
  game when the command runs.
- `AppSettings` gains a `chat` field (`ChatSettings`), a new last-but-one constructor parameter: code that builds
  `AppSettings` itself passes `null` or a `ChatSettings`.
- `SendChatMessageCommand` gains `offlineDelivery` (`Boolean`), the **last** constructor parameter (after
  `initiator`). `false`: a `WHISPER` to an addressee who is out of game is refused with `TARGET_OFFLINE` and nothing is
  published; `null` (an older platform) reads as `true`.
- `SendChatMessageResult` gains `targetInGame` (`Boolean`), the last constructor parameter. Set it on every `WHISPER`:
  `true` when the packet went to the addressee's game client, `false` when the addressee was out of game and the
  message went to the app only; leave it `null` on other channels. The platform reads delivery from it, not from
  `recipients`.
- New `ChatMetadataKey.UNDELIVERED`: the host sets it to `"true"` on the `ChatMessageEvent` of a whisper that reached
  no game client of its addressee (an in-game whisper to `Name*`, or a send from the app to an addressee out of game).

## nx-gs-adapter-api 0.122.0: private buy store slots in the runtime sync

**Breaking (source).** The canonical constructor of `CharacterRuntimeDto` takes a new last parameter,
`privateStoreBuySlots` (`Integer`): the maximum number of lines a private buy store of the character may hold right
now, independent of `privateStoreSellSlots`. A provider computes it from the same rules as the sell limit and passes
`null` when it does not report it. Code that builds `CharacterRuntimeDto` itself (providers, tests) adds the argument.

## nx-gs-adapter-api 0.120.0, nx-gs-adapter-core 0.51.0, nx-gs-gd-sync-core 0.16.0, nx-gs-db-migrations 0.5.0: command initiator, session checks, fishing gear

**Breaking.** Update the api, the core and gd-sync together and switch the host in one release.

- **Command initiator.** Every command carries a required `initiator` (`CommandInitiator`): who triggered it
  (`source` is `user` or the sending platform service; `userId` is set exactly for a user; optional `label`, `email`,
  `ip`). `NxCommand` has `getInitiator()`, and every command constructor and builder takes it. The core refuses a
  command without a valid initiator with `VALIDATION_FAILED` before your handler runs, and an `OwnerVerified` command
  also needs a user source (from core 0.56.0 only an owner-scoped one, see above), so a handler reads a valid initiator and never re-checks it. Its `ip` has already passed
  `ClientIdentifiers`. Code that builds commands itself (tests, tools) passes an initiator.
- **Removed `masterAccountId` and `initiatorIp`** from `StartOfflineFishingCommand`, `StopOfflineFishingCommand`,
  `ReviveCharacterCommand` and the private store start commands (`StartPrivateStoreCommand`), with no deprecated
  copy. Read `initiator.getUserId()` for the master account and `initiator.getIp()` for the request IP, and pass them
  on to `AppSessionStartRequest` as before. `BanCommand.issuedBy` and `SendCaptchaCommand.issuedBy` stay: they are the
  name the record shows in the game, not the attribution.
- **Package move.** `AppSessionStartRequest`, `AppSessionStartOutcome`, `ClientLoginOutcome`, `OfflineSession` and
  `OfflineSessionPlacement` moved from `app.l2nx.gs.adapter.api.spi.model` to
  `app.l2nx.gs.adapter.api.spi.model.session`. Replace the imports; nothing else changed in them.
- **Session checks.** `NxAppSessions.check(characterId, spotPool, spotId)` answers an `AppSessionCheckOutcome`
  (`ALLOWED`, `CHARACTER_BUSY` with the open session, `SPOT_TAKEN`, `UNAVAILABLE`) without writing anything, taking a
  spot or calling `OfflineSessionHost`. The new `CheckOfflineFishingCommand` (result `AppSessionCheckResult`) asks
  whether a fishing start with these inputs would start now: run your start steps up to the first side effect and
  call `check` where the start calls `start`. A refusal is a successful check (`OK`, `allowed = false`). Until you
  register a handler the adapter answers the command as unsupported. Code that implements `NxAppSessions` itself adds
  `check`.
- **New refusal vocabulary.** `AlreadyActiveScope.IP` (your per-IP limit, counted under `initiator.ip`; an absent IP
  limits nothing), and the `AppSessionRefusalReason` values
  `NO_FISHING_SHOT`, `INVALID_FISHING_SHOT` and `FISHING_SHOT_GRADE_MISMATCH` for the new optional
  `StartOfflineFishingCommand.fishingShotItemId`. A `DAILY_LIMIT` refusal may now carry `retryAt`, the moment your
  daily allowance resets; leave it out when your build does not know that moment.
- **`ActivityMetadataKey`** names the keys of an activity-usage row `metadata` (`elapsed`, `remaining`, `rodItemId`,
  `baitItemId`, `fishingShotItemId`, `spotPool`, `spotId`); write `key()` instead of your own strings. The map stays
  open.
- **Open-sessions snapshot.** The core publishes `AppSessionsSnapshotEvent` (the ids of every open app session of the
  server) every 60 s and when the app-sessions module starts, and republishes a session end until the platform has
  acknowledged it. Bump `nx-gs-db-migrations` to 0.5.0 with the core: its changesets add the column this needs.
- **Fishing gear catalog.** New game data providers `FishingBaitProvider`, `FishingRodProvider` and
  `FishingShotProvider` (entities `fishingbait`, `fishingrod`, `fishingshot`). Optional: a server without fishing
  registers none. A host that implements them registers each in `META-INF/services` and returns `null` from
  `snapshot()` until its data is loaded.
- **An empty game data snapshot now deletes.** A registered provider that returns an empty collection (or an empty
  `Optional` from `GearScoreRulesetProvider`) makes the platform delete every row of that entity for the server.
  Return `null` while your data is not loaded, never an empty collection.

## nx-gs-adapter-api 0.119.0: `clanId` and `allianceId` on chat messages

**Breaking for Java code only.** `ChatMetadataKeys.CLAN_ID` and `ChatMetadataKeys.ALLIANCE_ID` are removed, with no
deprecated copy. `ChatMessageEvent` now has the fields `clanId` and `allianceId` (`Long`, nullable) on every channel;
its constructor takes them as two new trailing parameters, and the builder has `clanId(...)` and `allianceId(...)`.

- A host that wrote the clan and alliance ids into the event `metadata` sets the two fields instead and stops writing
  those keys: the platform no longer reads them from `metadata`.
- The fields hold the speaker's clan and alliance at the moment of speaking. A message without a legal sender carries
  the addressee: on `CLAN` its clan and alliance, on `ALLIANCE` only the alliance. No clan or alliance means `null`.
- Code that calls the `ChatMessageEvent` constructor directly passes `null` for both new parameters, or the ids.

## nx-gs-adapter-api 0.119.0, nx-gs-adapter-core 0.50.0: revive of a dead character

Additive: a host that does not handle the new command needs no change. Until it does, the platform offers no revive for
the server (the published app settings carry no `revive` group), and an older host answers the command as any unknown
one.

- New `ReviveCharacterCommand` / `ReviveCharacterResult`: gets a dead character up at a restart point (`TOWN`), with the
  client connected or already closed. A host that wants the feature registers a handler for it and refuses with a
  `ReviveRefusalReason` code where the revive is not possible.
- New `AppRules` members `reviveEnabled()`, `reviveTownMode()` and `reviveTownSpotPools()`, and the keys
  `app.revive.enabled` (default `true`), `app.revive.town.mode` (`NATIVE` by default, or `SPOT_POOL`) and
  `app.revive.town.spot-pool`, see [configuration](/adapter/configuration/#app-settings-file). A server file without
  them keeps working. `AppSettings` gains a `revive` field; its public constructor takes it as a new parameter, so
  code that builds `AppSettings` itself passes `null` or a `ReviveSettings`.

## nx-gs-adapter-api 0.117.1, nx-gs-adapter-core 0.49.1: `LifeStoneGrade.JEWELRY`, `GameSettingsProvider`

**Breaking for Java code only.** The `LifeStoneGrade` constant `ACCESSORY` is now `JEWELRY` (neck, ear and finger
slots); no deprecated copy is kept. A host that builds life stone data replaces the constant, nothing else; the grade
is sent by name, so a host not yet updated keeps sending `ACCESSORY` until it is rebuilt.

Additive: the optional `GameSettingsProvider` (see [api](/adapter/modules/nx-gs-adapter-api/)) publishes the engine
configuration (enchant caps, attribute limits, mail fees, the offline private store fee). A host without it keeps
working and publishes no game settings; a host that implements it registers it in `META-INF/services` and returns
`null` from `gameSettings(...)` until its configuration is loaded. Two registered implementations fail the module.

## nx-gs-adapter-api 0.116.0, nx-gs-gd-sync-core 0.15.0: `StatModifier`, augmentation catalog

**Breaking for Java code only.** `SkillStatModifier` (package `app.l2nx.gs.adapter.api.kafka.sync.gd.skill.effect`)
is now `StatModifier` in `app.l2nx.gs.adapter.api.kafka.sync.gd`: skills and item options share it. Fields, getters,
builder and JSON are unchanged, and no deprecated copy is kept. A host that builds skill data replaces the import and
the class name, nothing else.

Additive: three new game data providers, `ItemOptionProvider`, `AugmentationTargetGroupProvider` and
`LifeStoneProvider` (entities `itemoption`, `augmentationtargetgroup`, `lifestone`). A host without them keeps working;
a host that implements them registers each in `META-INF/services` like the other providers and returns `null` from
`snapshot()` until its data is loaded. Update `nx-gs-gd-sync-core` together with the api, since it is the module that
publishes them.

## nx-gs-adapter-api 0.115.0, nx-gs-adapter-core 0.48.0: open sessions of a type, `APP_INTERRUPTED`

Additive: a host that uses neither addition needs no change.

- New `NxAppSessions.findOpen(ActivityType activity)`: every session of that type the adapter holds (running, awaiting
  the restore after a restart, a start in flight, an end still being written), ordered by `startedAt`, then id. It
  reads memory only, so any thread may call it; without a running session engine it answers an empty list. Call it
  right before `hostReady()` to count the sessions awaiting the restore against your per-account and per-device limits
  and to keep their spots (`OfflineSession.getSpotPool()`, `getSpotId()`) out of your free-spot pick.
- New end reason `LogoutReason.APP_INTERRUPTED`, accepted by `NxAppSessions.onActionEnded`: the game stopped the placed
  character's action (it was teleported, the tool or consumable the action needs vanished, the action failed to
  restart). Use it instead of `KICKED` (a staff kick) or `APP_STOPPED` (the player's stop). Send it only once the
  platform accepts it: a new reason reaches the adapter first, then the platform, then the host.

## nx-gs-adapter-api 0.114.0, nx-gs-adapter-core 0.47.0: default title of a placed character

`app.phantom.title.text` now defaults to `l2nx.app` instead of no title. A server file without the key shows
`l2nx.app` over characters the app placed in the world. To keep the character's own title, set the key to an empty
value (`app.phantom.title.text=`). No code change for hosts.

## nx-gs-adapter-api 0.112.0, nx-gs-adapter-core 0.46.0, nx-gs-db-migrations 0.4.0: private-store start cooldown

**What changed.** A private store started from the app can no longer be restarted right away to dump prices: a new
start of a character waits a few minutes after the real start of that character's previous app private store. The
adapter carries the rule and the data; the host enforces it.

- New key `app.private-store.start-cooldown-minutes` of `l2nx-app.properties` (default `5`, `0` turns the rule off,
  `0`-`1440`; see [configuration](/adapter/configuration/#app-settings-file)) and its typed value
  `AppRules.privateStoreStartCooldownMinutes()`.
- New `NxAppSessions.findLastStartedByCharacter(int characterId, ActivityType activity)`: the character's session of
  that type with the latest real start, open or closed. Same rules as the master-account read: starts that never
  really happened do not count.
- Renamed: `NxAppSessions.findLastStarted(UUID, ActivityType)` is now `findLastStartedByMasterAccount(UUID,
ActivityType)`; no deprecated copy is kept.
- Both reads complete the future exceptionally on a database failure and also while the adapter's session engine does
  not run (still booting, disabled, or not started). Before this release the master-account read answered an empty
  `Optional` in that case.
- New refusal token `PrivateStoreReason.COOLDOWN` (`INVALID_STATE`, with `retryAt`).
- The settings snapshot `AppSettings`: new `privateStoreStartCooldownMinutes`, and `startCooldownMinutes` is renamed to
  `fishingStartCooldownMinutes` (getter and builder method too). The constructor takes the new field, so code that
  builds `AppSettings` (tests included) uses the builder.
- New changeset `0010` of `nx-gs-db-migrations`: an index of the adapter's session table that serves the per-character
  read. The adapter applies it at start, like the earlier changesets.

**What to do.**

1. In every private-store start from the app (sell, package sell, buy), when
   `NxAppRules.current().privateStoreStartCooldownMinutes()` is above `0`, read
   `findLastStartedByCharacter(characterId, ActivityType.OFFLINE_PRIVATE_STORE)` and refuse the start with `COOLDOWN`
   and `retryAt` = its `startedAt` plus the cooldown while that moment is still ahead. Wait for the future on your
   command thread, never on the adapter IO pool.
2. A failed read refuses the start as temporarily unavailable, never as "no previous store".
3. Never apply the cooldown to a stop: closing a store is always allowed.
4. Rename calls of `findLastStarted(masterAccountId, activity)` to `findLastStartedByMasterAccount`, and uses of
   `AppSettings` `startCooldownMinutes` to `fishingStartCooldownMinutes`.
5. Upgrade `nx-gs-db-migrator-liquibase5` to 0.2.2: it brings `nx-gs-db-migrations` 0.4.0 (changeset 0010).

## nx-gs-adapter-api 0.111.0, nx-gs-adapter-core 0.45.0: app settings file

**What changed.** The adapter now owns the per-server app settings: the file `l2nx-app.properties` (see
[configuration](/adapter/configuration/#app-settings-file)), validated as a whole and reloaded without a restart.
The host no longer supplies or publishes settings. A host that implements `OfflineSessionHost` or calls
`NxAppSessions` must adapt in the same release that upgrades the api and the core:

- `OfflineSessionHost.settings()` is removed; delete the implementation.
- `OfflineSessionSettings` is removed. Its values are now keys of the file: return threshold, retention days, restore
  batch size and pause.
- `NxAppSessions.publishSettings` is removed: the adapter publishes the settings itself. Stop calling it and drop the
  host code that built `AppSettings`.
- `OfflineSession` has a new nullable `returnThresholdMs`, fixed at the session's start; the `returnToOrigin` flag of
  `removeFromWorld` is computed from it.
- New: `NxAppSessions.findOpenByMasterAccount` and `findLastStarted`, and `NxAppRules` (`NxAdapter.appRules()`,
  `ConnectContext.appRules()`, `CommandContext.appRules()`) for the typed rules.

**What to do.**

1. Remove `settings()` from your `OfflineSessionHost` and the calls to `publishSettings`.
2. Create `l2nx-app.properties` next to `l2nx.properties`, starting from the
   [reference file](https://github.com/l2nx/nx-gs-adapter/blob/master/l2nx-app.properties), and move your former
   settings values into it. Every session type is off by default: enable the ones the server offers.
3. Read the rules (cooldowns, durations, windows, spot pool) from `NxAppRules.current()` once per check instead of
   from your own configuration.
4. If you build `OfflineSession` yourself (tests included), pass the new `returnThresholdMs`.

The schema changes (a nullable column and an index on the adapter's session table) are applied by the adapter's
migrator at start.

## nx-gs-adapter-api 0.110.0: private-store contract

**What changed.** The private-store commands and events were reshaped. A host that handles `StartPrivateStore*`
commands, refuses a store start or purchase, or reads purchase events must adapt in the same release that upgrades
the api:

- A new `StartPrivateStoreBuyCommand` opens a buy store; its lines are `WantedLine` (`itemTemplateId`, `count`,
  `priceAdena`). `StartPrivateStoreSellCommand` and `StartPrivateStorePackageSellCommand` now extend the new
  `StartPrivateStoreSellingCommand`, which carries `getLines()` and `getSellerFeePercent()`; the common base
  `StartPrivateStoreCommand` no longer has them.
- `DroppedLine` takes a required `lineIndex` (0-based index into the command's `lines`), and its `itemId` is
  nullable.
- `PrivateStoreFees`, `MAX_FEE_PERCENT` and `BuyFromPrivateStoreCommand.MAX_LINES` are removed: limits are the
  platform's decision. A fee percent is validated only as not negative (seller fee also at most 100); refuse an
  oversized purchase with `TOO_MANY_LINES`.
- The `WellKnown*` private-store constant classes are replaced by the enums `PrivateStoreReason`,
  `DroppedLineReason` and `PrivateStoreMetadataKey`. `SellerFee` is now `PrivateStoreFee`, and
  `PrivateStoreMetadata` reads the seller and buyer fee from a purchase event's metadata.
- The purchase metadata `source` is now a `SessionSource` name, `CLIENT` or `APP` (it was `in_game` or `remote`).
- New lenient parsers return `null` for an unknown token: `SessionSource.fromToken` and the `fromToken` of the new
  enums.

**What to do.**

1. Replace the removed constants and classes with the enums and types above; take the `lines` of a sell command from
   `StartPrivateStoreSellingCommand`.
2. Fill `lineIndex` in every `DroppedLine` you report.
3. Send `CLIENT` or `APP` as the purchase `source`, and read it with `SessionSource.fromToken`.
4. Handle `StartPrivateStoreBuyCommand` to support buy stores.

## nx-gs-adapter-core 0.40.0: adapter-owned schema migrations

**What changed.** The adapter now creates and updates its own `l2nx_*` tables in the game database itself, before
any module starts. A game server without a schema migrator on the classpath goes `FAILED` at start.

**What to do** on a game server (a login server is not affected):

1. Run the server on Java 17 or newer.
2. Add [`nx-gs-db-migrator-liquibase5`](/adapter/modules/nx-gs-db-migrator-liquibase5/) and
   `org.liquibase:liquibase-core` 5.x to the runtime classpath, in the same release that upgrades the core.
3. Make sure exactly one `JdbcConnectionSource` is registered, and that its database user has write and DDL rights
   on the `l2nx_*` tables and `CREATE` in the schema.
4. Remove the host's own DDL for `l2nx_*` tables, if it had any: the adapter owns them now. An existing
   `l2nx_command_receipts` table is adopted as is, with its data.
5. If the host reads `l2nx_*` tables during its boot before `NxAdapter.start()`, call `NxAdapter.migrateSchema()`
   first.
