---
title: nx-gs-adapter-api
description: Contracts and SPI shared by the host, the adapter modules and the platform.
sidebar:
  order: 2
---

Contracts of the adapter: the data it sends to the platform and the service provider interfaces (SPI) that the host
and the modules implement. The host compiles its integration against this artifact.

## Coordinates

```text
app.l2nx:nx-gs-adapter-api
```

Java 8. Release tag `api/vX.Y.Z`. Versions on
[maven-oss](https://artifacts.l2nx.online/service/rest/repository/browse/maven-oss/app/l2nx/nx-gs-adapter-api/).

## When the host needs it

Always: it comes transitively with [`nx-gs-adapter-core`](/adapter/modules/nx-gs-adapter-core/). Keep it at the
version the core declares.

## What the host implements

Every provider is registered in `META-INF/services/<interface name>` and discovered through `ServiceLoader`. The
interfaces live in `app.l2nx.gs.adapter.api.spi.provider`.

| Provider                    | Read by                                                                                           | Required                          |
| --------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------- |
| `JdbcConnectionSource`      | core, [db-sync](/adapter/modules/nx-gs-db-sync-core/)                                             | exactly one on a game server      |
| `SchemaMigrator`            | core; shipped in [`nx-gs-db-migrator-liquibase5`](/adapter/modules/nx-gs-db-migrator-liquibase5/) | exactly one on a game server      |
| `DbSchemaProvider`          | [db-sync](/adapter/modules/nx-gs-db-sync-core/)                                                   | with db-sync                      |
| `RuntimeStateProvider`      | [runtime-sync](/adapter/modules/nx-gs-runtime-sync-core/)                                         | with runtime-sync                 |
| Game data providers (below) | [gd-sync](/adapter/modules/nx-gs-gd-sync-core/)                                                   | one per catalog the server offers |
| `GameDataReadinessProvider` | [gd-sync](/adapter/modules/nx-gs-gd-sync-core/)                                                   | no                                |
| `OfflineSessionHost`        | core (app sessions)                                                                               | no                                |
| `GameSettingsProvider`      | core (settings sync)                                                                              | no                                |

Game data providers: `ItemTemplateProvider`, `NpcTemplateProvider`, `SkillProvider`, `RecipeTemplateProvider`,
`ArmorSetTemplateProvider`, `SoulCrystalProvider`, `ExperienceLevelProvider`, `ClassTemplateProvider`,
`InstanceTemplateProvider`, `GearScoreRulesetProvider`, `ItemOptionProvider`, `AugmentationTargetGroupProvider`,
`LifeStoneProvider`, `FishingBaitProvider`, `FishingRodProvider`, `FishingShotProvider`, `LocationProvider`,
`EnchantScrollProvider`, `EnchantSupportItemProvider`, `AttributeStoneProvider`, `ShopProvider`.

Until its data is loaded a provider returns `null` from `snapshot()`. An empty collection (an empty `Optional` for
`GearScoreRulesetProvider`) means the catalog is empty, and the platform deletes every row of that entity for the
server.

`ItemTemplateProvider` supplies two prices per item. `referencePrice` is the base price of the template.
`npcSellPrice` is what an NPC merchant pays for one unit when a player sells it, with the server's sell price modifier
already applied; it is `null` when merchants do not buy the item. The host fills both in its templates.

It also says what a player may do with the item from the app: `equippable` and `usable`, see
[Wearing and using an item](#wearing-and-using-an-item). `null` means that the host does not know, and the app then
offers nothing.

The three fishing providers describe the gear the server accepts: every item it takes as a bait, a rod or a fishing
shot, with the chance, fishing time and grade its fishing uses for that item. A server without fishing registers
none.

The three augmentation providers describe the catalog the server rolls from: every item option the engine loaded
(augmentation and enchant options share one id space), the groups of item templates that roll the same way, and each
life stone with the groups it accepts and the probability of every option per slot. The server computes those
probabilities with its own roll code; the platform stores them as they are. The same life stone registry gives an item
template its subtype: `ItemTemplate.etcItemType` of a registry item is `LIFE_STONE` (`etcItemType()` of its record).

The two enchant providers describe the enchant registry of the server: every item the engine accepts in the enchant
window as an enchant scroll or an enchant support item, with the item type and grade it enchants and the enchant levels
it accepts. The same registry gives an item template its enchant subtype: `ItemTemplate.etcItemType` of a registry
item is `etcItemType()` of its record, and enchant material outside the registry is sent as `SCROLL` or `NONE`.

`GameSettingsProvider` gives the engine configuration as the engine applies it (enchant caps, attribute limits, mail
fees and limits, the offline private store fee, the fishing limits), so the platform knows the server's rules. The adapter calls it
from its IO threads on connect and every 5 minutes; the provider builds the snapshot from the live configuration on
every call, so a reloaded configuration reaches the platform within one period. `null` means the host is not ready
yet; a call that throws is logged once per failure streak and retried on the next period.

Modules implement `app.l2nx.gs.adapter.api.spi.AdapterModule` (a public class with a public no-argument
constructor). At connect a module receives a `ConnectContext` with the adapter's capabilities: events, commands, sync
triggers, game data and the IO pool. A host that publishes events or handles platform commands does it from its own
`AdapterModule`. A module that throws goes `FAILED`; the other modules keep running.

A command handler is bound by the simple name of its command class, once per connect: registering a name that is
already taken (the same class again, or another class with the same simple name) throws `IllegalStateException`, so
the registering module goes `FAILED`. A host's own command classes carry a prefix specific to the host in their simple
name, so they never take the name of a platform command, present or future.

## App sessions and app settings

`OfflineSessionHost` carries only the world side of an app session (place, restore and remove the character). The
rules come from the [app settings file](/adapter/configuration/#app-settings-file) through `NxAppRules`, whose
`current()` returns an immutable `AppRules` snapshot; `ConnectContext.appRules()` and `CommandContext.appRules()` give
the same instance. `AppRules` is grouped like the keys: `appSession()` (shared session rules and the groups
`fishing()`, `trade()`, `phantom()`, `restore()`, `shutdown()`, `history()`), `character()` (`revive()`,
`classChange()`, `itemEnchant()`), `chat()` and `mail()` (`sendFee()`, `acceptFee()`); a host checks the group of what it runs, for example
`appSession().fishing().enabled()`. `NxAppSessions` gives the host three reads for its start rules: the open sessions of a user
(`findOpenByUser`, in memory) for the one-session-per-account check, the latest started session of a
user (`findLastStartedByUser`, a database read) for the fishing start cooldown, and the latest
started session of a character (`findLastStartedByCharacter`, a database read) for the private-store start cooldown
only. A failed database read completes its future exceptionally; the host refuses the start as temporarily
unavailable. `findOpen` (in memory) lists every open session of a type, those awaiting the restore included: the host
calls it right before `hostReady()` to reserve their limits and spots. Every `OfflineSession` carries the
`returnThresholdMs` it started with. The session types live in `app.l2nx.gs.adapter.api.spi.model.session`.

A session's result travels in numbered blocks. While a session runs, the host cuts its recorder every
`NxAdapter.sessionResultCheckpointInterval()` (key `l2nx.session.result.checkpoint-interval-seconds`) and whenever
`ActivityType.primaryOf` of the character's running activities changes, and each block that records something goes
out as a `SessionResultCheckpointEvent` (`sequence` from 1). The end event carries the last block with
`resultSequence` and `resultActivity`, with empty sections when nothing accrued since the last cut: `result = null`
means the result is unknown. A host cuts its client sessions itself; for an app session the engine calls
`OfflineSessionHost.cutSessionResult` on the interval (the default answers `null`, which means no checkpoints and an
end that carries the whole session). `OfflineSessionHost.takeSessionResult` gives the engine the last block, what
accrued since the last cut, for the end event. It runs once after every `removeFromWorld` and at a graceful stop for
a session left open; the default answers `null`. A restore hands the stored block back as
`OfflineSession.getCarriedResult()`. Experience that no `ExperienceSource` explains goes in
`SessionResultExperience` with `source = null` and the raw token in `process`. `NxRuntimeSync` (`ConnectContext.runtimeSync()`,
`NxAdapter.runtimeSync()`) is the runtime sync start gate: the host calls `hostStarted()` once its start is published.

`NxAppSessions.check(characterId, spotPool, spotId)` is the check mode of a start: it runs the adapter's own start
checks (one open session per character, a free spot) and answers an `AppSessionCheckOutcome` (`ALLOWED`,
`CHARACTER_BUSY` with the open session, `SPOT_TAKEN`, `UNAVAILABLE`) without writing anything, taking a spot or
calling `OfflineSessionHost`. It backs the check commands (`CheckOfflineFishingCommand`): the host runs its start
steps up to the first side effect and calls `check` where the start calls `start`, so a check and a start never
answer differently. The command's `AppSessionCheckResult` may carry the character's current activity `usage` row, on
an allowed and on a refused check, once the host has found the character. An `ALREADY_ACTIVE` refusal of a start or a
check may name the character that holds the slot (`blockedByCharacterId`, every scope but `CHARACTER`).

Every command carries `initiator` (`CommandInitiator`): who triggered it, with the platform user, an optional label,
email and request IP. The core validates it before the handler runs; host rules read the user from
`initiator.getUserId()` and the request IP from `initiator.getIp()`. An `OwnerVerified` command that acts for a
player's character (`ownerScoped()`, `true` by default) needs a `user` initiator; `SendChatMessageCommand` is
owner-scoped only with a `senderCharacterId`, so an announcement may come from a platform service with a `null`
`getUserId()`.

## Reviving a dead character

`ReviveCharacterCommand` asks the host to get a dead character up at a restart point (`TOWN` today, the game's "to
village"), with the client still connected or already closed; with `disconnectClient` a connected client is closed and
the character stays out of the game at the restart point. The host registers a handler like for any other command and
replies with `ReviveCharacterResult` (the restart point, where the character stands, whether a client was closed) or a
refusal whose reason is a `ReviveRefusalReason`. A retry with the same `idempotencyKey` answers the recorded result.
The settings come from `AppRules.character().revive()`: `enabled()`, `townMode()` (`ReviveTownMode.NATIVE` or
`SPOT_POOL`) and `townSpotPools()`; see [configuration](/adapter/configuration/#app-settings-file) for the
`app.character.revive.*` keys.

## Teleporting a character

`TeleportCharacterCommand` asks the host to move a character that is in the world to a destination, the way the game
does it when the player uses the same action in the client. The destination is a `TeleportDestination`: a `type` and
the fields of that type. Today the only type is `BOOKMARK`, a point the player saved in the game ("My Teleports"),
named by `bookmarkId`. `type` is an open vocabulary (`TeleportDestinationType`) and travels as a string, so a host that
does not know a newer type refuses it with `DESTINATION_UNSUPPORTED`. The host runs the game's own conditions and cost,
and replies with `TeleportCharacterResult` (`x`, `y`, `z` where the character stands) once the character has arrived,
never at the cast start; a refusal carries a `TeleportRefusalReason` (closed vocabulary). A host that handles no
teleport answers `UNSUPPORTED_COMMAND`.

`CancelTeleportCommand` aborts a teleport still being cast: the pending teleport then answers `CAST_CANCELLED`, and
the cancel answers `CancelTeleportResult` with `cancelled = true`. With nothing to abort it answers `cancelled = false`,
which is a success. The host keeps at most one pending teleport per character.

Two data flows go with the commands. The host publishes the character's saved points as `TeleportBookmarksDbDto`
(entity `teleportbookmarks` on the character db sync topic): the complete list of `TeleportBookmarkDbDto` (`id`, `x`,
`y`, `z`, optional `name`, `icon`, optional `tag`) and `max`, the number of points the character can save, replaced
wholesale on every change. A host that offers teleport publishes this entity; its presence is how the platform knows
the server supports it. While the character casts, the runtime row of `CharacterRuntimeDto` carries `cast`
(`CharacterCast`: `skillId`, `skillLevel`, `startedAt`, `endsAt`); it is `null` when the character casts nothing.

## Auto hunt

The character's auto hunt state is the db sync entity `autohunt` on the character topic: `AutoHuntDbDto` with
`active`, the `AutoHuntSettings` and an optional `zoneCenter`, replaced as a whole on every change. The settings name
concepts, not one client's switches: `targetMode`, `rangePreset` and `respectfulHunting` are required, every other
concept is nullable, and `null` means the server has no such setting (not that it is off). The vocabularies
`AutoHuntTargetMode`, `AutoHuntRangePreset` and `AutoHuntAoeMode` are closed.

`StartAutoHuntCommand`, `StopAutoHuntCommand` and `UpdateAutoHuntSettingsCommand` act on a character in the world the
way the game's own client does. Start uses the settings stored with the character; Update carries the complete
settings and replaces them. Start and Update reply `AutoHuntResult` with the state the game confirmed, once it did;
Stop replies `StopAutoHuntResult`, with `stopped = false` when nothing was running, which is a success. A refusal
carries an `AutoHuntRefusalReason` under `AutoHuntRefusal.REASON` (`AutoHuntRefusal.FIELD` names the setting for
`SETTING_UNSUPPORTED` and `SETTING_OUT_OF_RANGE`). A host without auto hunt answers `UNSUPPORTED_COMMAND`.

## Changing the active class

`ChangeCharacterClassCommand` asks the host to switch the active class of a character out of the game to another class
it owns (its base class or a subclass), named by a `CharacterClassRef` (class token and tier) in `clazz`. The host loads the character
without placing it in the world, runs its engine's own class switch, stores the character and replies with
`ChangeCharacterClassResult` (`previousClass` and `clazz`, both `CharacterClassRef`, and the new class's `level`) or a refusal whose reason is a
`ClassChangeRefusalReason`; a character in the game or in an app session is refused with `CHARACTER_ONLINE`. A retry
with the same `idempotencyKey` answers the recorded result. The setting is
`AppRules.character().classChange().enabled()` (key `app.character.class-change.enabled`, off by default).

## Enchanting an item

`EnchantItemCommand` asks the host to make one enchant attempt on an item of a character with an enchant scroll and,
optionally, an enchant support item. It runs for a character in the game whose client speaks protocol 557 and for a
character out of the game, which the host loads for the one command without placing it in the world. The command names
the item (`itemId`, `itemTemplateId`, `expectedEnchantLevel`), the scroll (`scrollItemId`, `scrollItemTemplateId`) and,
as a pair, the support item. The host plays the client's own packets into the game's own packet handlers
(`EnchantItemScenario` of `l2-protocol-game-p557-mapper` says which ones and reads the replies), so the checks, the
spends and the roll are the game's and the command repeats none of them. It replies with `EnchantItemResult`: `success`,
on a failure the `failureOutcome` (`EnchantFailureOutcome`: `DESTROY`, `RESET`, `DECREASE`, `RETAIN`),
`previousEnchantLevel` and the new `enchantLevel` (`null` when the item is gone), the `received` items (`ReceivedItem`,
e.g. crystals) and the changed rows in `items` and `deletedItemIds`, so the platform shows the item at once. An item
that is not what the command names is refused with `ITEM_CHANGED`. A refusal means that nothing was spent: compare the
materials after a refusal of the game, and answer `OUTCOME_UNKNOWN` when one is gone. A retry with the same
`idempotencyKey` answers the recorded result. After a crash, or any other end without a known outcome, the reply is
`OUTCOME_UNKNOWN`: leave the receipt open and never run the command again. The command carries `ownerVerified`
(`OwnerVerified`): `true` opens a device-bound item lock for the packets of the command, without it the game's handler
refuses the item and the reply is `ITEM_LOCKED`.

`CheckEnchantItemCommand` answers, for a character in the same two cases, which items the chosen scroll can enchant now:
`CheckEnchantItemResult` holds the `scrollType` (`EnchantScrollType`: `REGULAR`, `BLESSED`, `SAFE`, `CURSED`), the
`failureOutcome` and the `targets` (`EnchantTarget`: `itemId`, `itemTemplateId`, `enchantLevel`, the
`successChancePercent` the engine would use without a support item and `supportOptions`: every support item stack of the
character that fits this target with this scroll, each with its chance as `EnchantSupportOption`). `scrollType`,
`failureOutcome`, the chances and `supportOptions` are `null` when the host does not disclose them before an attempt; an
empty `supportOptions` means no support item fits.

A refusal carries an `EnchantItemRefusalReason` under `EnchantItemRefusal.REASON`. A character in the game with a client
of another protocol is refused with `CHARACTER_ONLINE` (a headless host answers `NO_HEADLESS_SESSION` when the character
has no headless session). `CHARACTER_BUSY` means that the character trades (a store or an exchange, in the game or
offline) or fishes (in the game or in an app session), that another command holds it, that the player's own enchant is in
progress or that the game's packet rate limit dropped the command's packet; nothing was spent.
The setting is `AppRules.character().itemEnchant().enabled()` (key `app.character.item-enchant.enabled`, off by default;
`FEATURE_DISABLED`). A host without item enchant answers `UNSUPPORTED_COMMAND`.

### Fees of app commands

A server may charge an item for an action from the app: `AppRules.character().itemEnchant().attemptFee()` for every
enchant attempt, `AppRules.character().itemAttribute().attemptFee()` for every attribute enchant attempt, `AppRules.character().itemAugmentation().rollFee()` for every augmentation roll, `AppRules.mail().sendFee()` for every mail `SendPlayerMailCommand` sends and
`AppRules.mail().acceptFee()` for every `AcceptMailCommand`. Each is a `FeeRules`: `enabled()`, `itemTemplateId()` and
`itemTemplateCount()`, both set whenever the fee is enabled (keys `<prefix>-fee.*` in the
[app settings file](/adapter/configuration/#app-settings-file), off by default). The host takes the fee inside the
command, in the same unit of work as the action and its command receipt, so a retry or a crash never charges twice
and a refused command takes nothing. An enchant, an attribute enchant and an augmentation roll run through the client's packets, so their fee
is checked before the receipt is claimed and charged after the outcome, for the attempts made; a refusal and an outcome
the game left unknown charge nothing. Check the fee together with what the command itself takes of the same item (the
enchant scroll, the attached adena, the cash on delivery) and refuse with `INSUFFICIENT_FEE` before anything is
taken, with the extension `appFee` (the fee the command asked for, a `Fee` object; the key is a constant of
`EnchantItemRefusal`, `EnchantItemAttributeRefusal`, `ItemAugmentationRefusal` and `MailRefusal`); an enchant attempt and an augmentation roll pay their fee whatever their outcome. The adapter does not know item templates, so validating the fee item is the host's: an item it
does not know or that is not stackable is a configuration error. Log it once per rules version and refuse the paid
command with `FEATURE_DISABLED`; never run it without the fee. The fee is the app's own: the
game client's actions and system mail (`SendMailCommand`) pay none, and the game's own mail fee in adena stays as it is.

Every fee a command charges, demands or accepts travels as one type, `Fee` (`domain.fee`: `itemTemplateId` and
`itemTemplateCount`, both positive; a zero fee is `null`, never a `Fee` with count `0`), under fixed names. `appFee` is
the app's own fee, `gameFee` is a charge the game applies by its own rules (mail postage, the receive fee in a peace
zone, the price of an augmentation roll), and `<role>AppFee` is the fee another party pays in the same command (`buyerAppFee`, `sellerAppFee` of the private
store); a percent rule is `buyerAppFeePercent` / `sellerAppFeePercent` on the store start and trade commands. A result
reports the fee actually taken, summed over every attempt of the command, and `null` when nothing was taken
(`SendPlayerMailResult` and `AcceptMailResult` carry `gameFee` and `appFee`, `EnchantItemResult` and
`EnchantItemAttributeResult` carry `appFee`, `RollItemAugmentationResult` carries `appFee` and `gameFee`, the private store results carry `buyerAppFee` and `sellerAppFee`). The consent
a player gives to a receive fee is `AcceptMailCommand.acceptedGameFee`, to the price of a roll
`RollItemAugmentationCommand.acceptedGameFee`. A refusal puts the required `Fee` under the same name in the extensions:
`appFee` with `INSUFFICIENT_FEE`, `gameFee` with `GAME_FEE_REQUIRED`. The fee metadata of a
private store purchase event is read with `PrivateStoreMetadata.sellerAppFee` / `buyerAppFee` (a `Fee` in adena) and
`sellerAppFeePercent` / `buyerAppFeePercent`.
The percent fee of a shop purchase is the exception, because it may be taken in several items: `BuyFromShopResult.appFee`
is a list of `Fee`, empty when nothing was taken, and its refusal carries the same list under `appFee`. Its settings are
`PercentFeeSettings` (`character.shop.buyFee`).
The settings snapshot carries the other fees as `FeeSettings` (`character.itemEnchant.attemptFee`, `character.itemAttribute.attemptFee`,
`character.itemAugmentation.rollFee`, `mail.sendFee`, `mail.acceptFee`), so the app shows the price before the player acts.

## Enchanting an attribute into an item

`EnchantItemAttributeCommand` asks the host to insert an attribute into an item of a character with attribute stones: up
to `count` attempts in a row with one stone stack, the way the game client's attribute window does. It runs for the same
characters as item enchant: in the game with a client of protocol 557, or out of the game.
The command names the item (`itemId`, `itemTemplateId`), the stone (`stoneItemId`, `stoneItemTemplateId`) and `count`;
the host plays the client's own packets into the game's own handlers (`EnchantItemAttributeScenario`), so the check, the
cap, the chance and the rolls are the game's. It replies
with `EnchantItemAttributeResult`: the `attribute` that landed on the item (an armor receives the stone's opposite),
`previousPower` and `power`, `successCount` and `failCount`, the `stopReason` (`AttributeEnchantStopReason`:
`COUNT_DONE`, `STONES_EXHAUSTED`, `INSUFFICIENT_FEE`, the first in this order when several hold, and `LIMIT_REACHED`
when the cap cut the batch short) and,
as for item enchant, `received`, `items`, `deletedItemIds` and `observedAt`. A failed attempt spends its stone and never
lowers the attribute. A refusal means that nothing was spent; a retry with the same `idempotencyKey` answers the
recorded result. A refusal after stones were spent, or a crash, is `OUTCOME_UNKNOWN`, final: the batch never runs again.

`CheckEnchantItemAttributeCommand` names a stone, an item or both and answers the pairs that fit now:
`CheckEnchantItemAttributeResult.entries` (`AttributeEnchantEntry`: the item and stone ids and templates, the
`attribute`, the current `power`, the `nextPower` after one successful attempt, the `maxPower` this stone can reach on
this item and the `successChancePercent`,
`null` when the host does not disclose it). A pair is an entry exactly when the engine's own pre-attempt check passes,
so a pair at its cap is absent. A pair that does not fit is an empty list, never a refusal.

A refusal carries an `EnchantItemAttributeRefusalReason` under `EnchantItemAttributeRefusal.REASON`; whatever the
game refuses about the pair, the cap included, is `STONE_NOT_APPLICABLE`. `CHARACTER_ONLINE` and `CHARACTER_BUSY`
mean the same as for item enchant. The setting is
`AppRules.character().itemAttribute().enabled()` (key `app.character.item-attribute.enabled`, off by default;
`FEATURE_DISABLED`), and `AppRules.character().itemAttribute().attemptFee()` charges every attempt made: a fee that
covers only some attempts runs those and stops with `INSUFFICIENT_FEE`, one that covers none is the refusal
`INSUFFICIENT_FEE`. Which items are attribute stones is the `AttributeStoneProvider` registry: the same registry object
gives an item template the subtype `ATTRIBUTE_STONE`. A host without attribute enchant answers `UNSUPPORTED_COMMAND`.

## Augmenting an item

`RollItemAugmentationCommand` asks the host to roll a life stone once on an item of a character, in the game or out of
it, as the game client's augmentation window does. The command names the item (`itemId`, `itemTemplateId`), the life stone
(`lifeStoneItemId`, `lifeStoneItemTemplateId`) and, when the engine charges for the roll, the `acceptedGameFee` the
player agreed to; the host runs its engine's own pre-roll check, materials, price and roll. On a clean item the drawn
augmentation goes on at once (`AugmentationRollOutcome.APPLIED`). On an augmented item a build with the browse mode
keeps the item as it is and holds the drawn augmentation as the character's candidate (`CANDIDATE`): the player
compares the two and either applies the candidate or rolls again. `RollItemAugmentationResult` carries the `outcome`,
the `previousAugmentation`, the drawn `augmentation`, the `appFee` and `gameFee` taken, and, as for item enchant,
`items`, `deletedItemIds`, `received` and `observedAt`. Every roll spends its life stone, materials and fees, whatever
it draws.

`ApplyItemAugmentationCommand` names the item and the `candidate` the player saw; the host puts it on only while it is
still the character's candidate and answers `CANDIDATE_CHANGED` otherwise. A character has at most one candidate: any
later roll, on any item and from the game client too, replaces or clears it; a roll refused before it spends leaves it.
Applying costs nothing.

`CheckRollItemAugmentationCommand` names a life stone, an item or both and answers the pairs the engine accepts now:
`CheckRollItemAugmentationResult.entries` (`AugmentationRollEntry`: the item and stone ids and templates, the
`materials` a roll spends besides the stone, the engine's `gameFee`, the `outcome` a roll gives and the item's current
`augmentation`) and the character's pending `candidate` (`AugmentationCandidate`), so the app restores the comparison
view even when no life stone is left. Pairs are filtered by what fits, never by what the character can pay. An item the
character does not have answers empty `entries`, a life stone it does not hold `MATERIAL_NOT_FOUND`.

A refusal carries an `ItemAugmentationRefusalReason` under `ItemAugmentationRefusal.REASON`, with `appFee` /
`gameFee` where the reason needs them, and comes before anything is spent. `CHARACTER_ONLINE` and `CHARACTER_BUSY` mean
the same as for item enchant; a roll is also `CHARACTER_BUSY` while the player's own window in the game holds a
candidate. A retry with the same `idempotencyKey`
answers the recorded result, and an outcome that cannot be determined is `OUTCOME_UNKNOWN`, final. The setting is
`AppRules.character().itemAugmentation().enabled()` (key `app.character.item-augmentation.enabled`, off by default;
`FEATURE_DISABLED`), and `AppRules.character().itemAugmentation().rollFee()` charges every roll. Which items are life
stones is the `LifeStoneProvider` registry: the same registry object gives an item template the subtype `LIFE_STONE`.
A host without item augmentation answers `UNSUPPORTED_COMMAND`.

An embedded host keeps the candidate in the adapter through `NxAdapter.augmentationCandidates()`
(`NxAugmentationCandidates`), so a paid candidate survives a restart: `put` stores the character's candidate in your
transaction with `rolledAt` set to your clock at the roll (whole seconds), `find` reads it, `delete` and
`deleteIfRollKey` remove it, and `pruneOld(age)` drops rows rolled more than `age` ago whose roll is settled: pass
`AppRules.character().itemAugmentation().candidateTtl()` and call it next to the command receipts' `pruneOld()`. Like
the receipts, the store never commits your connection, and every call throws until the adapter schema is migrated. It
holds no game rule: whether a stored candidate still fits the item and is younger than `candidateTtl()` is your check;
the roll reply's `candidateExpiresAt` and the check's `AugmentationCandidate.expiresAt` are `rolledAt` plus that
lifetime.

## Wearing and using an item

`SetItemEquippedCommand` puts an item on or takes it off, `UseItemCommand` uses one piece of a consumable. The game client
has one packet for both, and it toggles: sent for an item that is already on, it takes the item off. The equip command
therefore names the wanted state, and a host answers `OK` without a packet when the item is already in it.

The app shows the actions by two flags of `ItemTemplate`, and the host checks the same flags before it acts:

- **`equippable`:** the client's use of the item puts it on the character. Arrows, bolts, lures, skins and pet equipment
  are `false`.
- **`usable`:** one use takes one piece of this very item, every skill it casts affects the character itself, and every
  effect is harmless to offer from an app: a buff, a restore of HP, MP or CP, a removal of effects, SP, experience,
  vitality, fame, recommendations and PC points, the karma and PK count, protection from the losses of a death, the
  noblesse blessing, a reset of an instance entry limit, hair and face. Anything else is `false`: boxes, teleports, summons, transformations, books, and every effect the rule does not know.

Both results carry the rows of every changed item, the ones pushed out of their slots included. A refusal puts an
`ItemUseRefusalReason` under `ItemUseRefusal.REASON` and means that nothing was spent, except `OUTCOME_UNKNOWN`: after
it the command is never run again. With `REUSE_DELAY` a host that knows the rest of the reuse adds
`ItemUseRefusal.REUSE_REMAINING_MS`.

`SetItemEquippedScenario` and `UseItemScenario` of `l2-protocol-game-p557-mapper` play the exchange. The second takes two
things from its runner: the count of the item just before the packet, and the ids of the skills it casts on use,
because a server may name the skill instead of the item when the reuse is not over.

## Shops from the app

`OpenShopCommand` opens the game's shops from the app, `BuyFromShopCommand` buys one entry. Both name an `opener` (an NPC
by its template id, or the Community Board) and the `path`: the buttons and links the player clicked, each with its
number in the dialog, its label (`null` for a button that shows no text, an icon) and the values of its inputs. The host opens the opener and plays every click on the
dialog it just received, on every command, so the game's own handlers decide what a page shows and what a shop costs.

- **Before the first click** check the settings: `AppRules.character().shop().enabled()` and `communityBoard()`
  (`FEATURE_DISABLED`), `npcTemplateIds()` (`NPC_NOT_ALLOWED`). Before each click check that you allow it from the app
  (`ACTION_NOT_ALLOWED`) and that its number and label still match (`WINDOW_CHANGED`).
- **Open** answers `OpenShopResult`: an `HtmlDialog` or a `ShopSnapshot`. The html leaves with click numbers in `data-click`
  and without the server's bypass keys. An empty `path` answers the opener's own dialog. `HtmlDialog.buttons` lists the
  buttons and links of the html: `click` and `label` for the next click, and `type`, what the button opens (`HTML_DIALOG`,
  `SHOP`) or `NOT_ALLOWED` when you refuse the click; `null`: unknown beforehand. One rule decides the type and the refusal.
- **Buy** first compares the live entry with `expectedIngredients`, the ingredients of one purchase as the player saw them;
  another shop, no such entry or other ingredients are `PRICE_CHANGED` and nothing is spent. `paid` includes the game's
  tax; `received` holds only what was put into the inventory.
- **The fee** is `AppRules.character().shop().buyFee()` (`PercentFeeRules`): for every item template of `itemTemplateIds()`
  the price contains, the price in it times `amount` times `percent()` / 100, rounded up, charged after the purchase. Check the
  price and the fee together before the purchase packet (`INSUFFICIENT_FEE`, with the list of `Fee` under
  `BuyFromShopRefusal.APP_FEE`).

A refusal puts a `ShopRefusalReason` under `BuyFromShopRefusal.REASON` for both commands and means that nothing was spent,
except `OUTCOME_UNKNOWN`: after it the purchase is never run again. A retry of a purchase with the same `idempotencyKey`
answers the recorded result.

## Player mail from the app

The mail of a character is acted on through six commands in `kafka.commands.mail`, all owner-scoped by `characterId`:
`SendPlayerMailCommand`, `AcceptMailCommand`, `ReturnMailCommand`, `CancelMailCommand`, `DeleteMailCommand` and
`ReadMailCommand`. The contract asks only for what a game client sees, so a host inside the server and a headless
client fill it the same way. The first four carry `ownerVerified`, `deadline` and `idempotencyKey`; delete and read
change only a flag and are idempotent without them. `SendMailCommand` (a system mail) is not part of this family.

A command on an existing mail names it by `MailRef` (`domain.mail`: `mailId` and `expiresAt`). The server may give the id
of a removed mail to a new one, so the id and the expiry are the identity, and `MailRef.equals` is
the only comparison: the Unix seconds of `expiresAt`, capped at the maximum of `int`, so a ref read from a client
packet matches the real expiry after 2038. A live mail under `mailId` with another expiry is `MAIL_NOT_FOUND`, and no
packet is sent.

- **Send:** `receiverName` and the nullable `receiverCharacterId`, `title`, nullable `body`, `items`
  (`PlayerMailItem`: `itemId`, `itemTemplateId`, `count`), nullable `adena` and nullable `codAdena`. `items` hold no
  adena stack, no duplicate `itemId` and only positive counts. A host that can resolve names answers
  `RECEIVER_NOT_FOUND` when the name now belongs to another character than `receiverCharacterId`; a host that sees
  only names ignores the id. The result carries `mailId` and the nullable `gameFee` and `appFee`.
- **Accept:** `mail`, the nullable `codAdena` the player agreed to pay (`null` for none) and the nullable
  `acceptedGameFee`. A mail that asks another amount is `COD_CHANGED` with the live amount under
  `MailRefusal.COD_ADENA`; a game fee above the consent is `GAME_FEE_REQUIRED`; both are refused before any packet. The
  result carries the received items (`MailItemMovement`) and the nullable fees.
- **Return, cancel, delete:** `ReturnMailCommand` and `CancelMailCommand` carry `mail`; `DeleteMailCommand` carries
  `mail` and `MailDeletionSide side` (in a returned mail the character is always the `RECEIVER`). The host decides
  before the packet what the game answers with silence: a system mail or one without attachments is
  `MAIL_NOT_RETURNABLE`, a delete of a mail with attachments is `MAIL_HAS_ATTACHMENTS`, a mail this side already
  deleted is `OK`. A cancel after the receiver took the items is `MAIL_ALREADY_ACCEPTED`.
- **Read:** `mail`; a mail already read answers `OK`. Delete and read answer `OK` only after the stored flag was read back.

A refusal means that nothing was spent or moved. After a refusal or silence of the game the host compares the mail, its
attachments and the character's items, by template and count, with the state before the packet: unchanged is a refusal,
changed or not provable is `OUTCOME_UNKNOWN`, which is never executed again under the same key. The whole family shares
one vocabulary: `MailRefusalReason` (package `kafka.commands.mail.model`; the javadoc of the enum names the
`CommandStatus` each reason travels with) is written under `MailRefusal.REASON`, next to the extension keys of
`MailRefusal` (`itemId`, `side`, `requiredAdena` and `availableAdena`, `requiredSlots` and `freeSlots`, `gameFee`,
`appFee`, `codAdena`), present only when the host knows the value. A consumer of an older api that meets a reason it
does not know on a command that spends or moves reads the outcome as unknown, never as a refusal. A host whose game
enforces a pause between two mails answers `RATE_LIMITED` with `MAIL_SEND_TOO_SOON`.

The mail events follow the same identity. `MailSentEvent` carries `mail` (`MailRef`), the nullable `sentAt` (`null`: the
mail was seen, not its sending), the nullable `type` (`MailType`: `PLAYER` or `SYSTEM`), `returned`, `sender` and
`receiver` (`MailParty`: nullable `characterId` and `name`), the nullable `title` and the nullable `content`
(`MailContent`: `body`, `attachments`, `codAdena`). `content = null` means not known yet, as for a mail a headless host
saw only in the list; an empty `attachments` means none. The sender of a system mail has no id (`characterId = null`,
never `0` or `-1`), and its name is the author the mail was created with, `null` when it has none, never a placeholder
the client shows. A returned mail is `PLAYER` whatever sender code the server uses. A host may send `MailSentEvent`
again for the same mail under a new `eventId` once it knows more; a consumer notifies about or counts a mail once per
server and `MailRef`. `MailAcceptedEvent`, `MailReturnedEvent`, `MailCancelledEvent`, `MailDeletedEvent` and
`MailReadEvent` carry `mail` (`MailRef`) instead of a bare id; the ids of characters and the new item id in them are
nullable. The host builds every event before it frees the mail, so the event of a deleted row still carries its expiry.
`MailItemMovement` and `MailDeletionSide` live in `kafka.events.mail.model`.

The host publishes the event of a transition whichever path caused it: the game client, a command or the expiry of the
mail (`MailReturnedEvent`, or `MailDeletedEvent` with side `RECEIVER`). It publishes after the change is stored, also
when no attachments moved. Send, accept, return and cancel run at most once per `idempotencyKey`: the host records the
key before the packet, a repeat of a finished command gets the stored result, and a repeat of one whose end was not
recorded is `OUTCOME_UNKNOWN`.

`GameSettings.mail` (`MailSettings`) carries `feeAdena`, `feeAdenaPerAttachment`, `maxTitleLength`, `maxBodyLength` and
`maxAttachments`; `null` means unknown, and a group with every field `null` says that mail works. A published snapshot
without the `mail` group means the build has no mail. The adena a sender pays for one mail is
`feeAdena + feeAdenaPerAttachment * attachedLines`, every attached item line counting once whatever its quantity.

## Clan divisions

A clan division is a group of clans of one server that share access to sieges, zones or bosses; the host decides
which divisions exist and who is in them. The host publishes `ClanDivisionSnapshotEvent` (family `clan`): one
`ClanDivisionSnapshotEntry` per division with its `code` (UPPER_SNAKE, the identifier), localized `name`,
`sortOrder`, its `parts` and its `clans`. A part (`ClanDivisionPart`) is the right to register for the division's
sieges (`SIEGE`) or access to its bosses (`EPIC_BOSS`, `RAID_BOSS`, with the boss `npcId` when the host keeps a list
per boss, `null` when one list covers them all). A part also names what it opens: `castleIds` on a `SIEGE` part (the
castles whose sieges belong to the division), `npcIds` on a shared boss list (the bosses it covers); both are empty
elsewhere and when there is nothing to name. Within its division a part is identified by its key
(`ClanDivisionPartKey`: `type` + `npcId`). `clans` lists every clan holding at least one part, each with the keys of
the parts it misses: an empty `missing` is a member, a non-empty one a partial clan. `complete = true` lists every
division of the server, and the platform drops the ones missing from it; `complete = false` lists only some and drops
none. Publish on change and on a heartbeat; consumers keep the newest `eventId`.

`ChangeClanDivisionsCommand` asks the host to give a clan the parts in `add` and take the parts in `remove`, each a
`ClanDivisionPartRef` (division `code` plus the part key): a whole division is every part the snapshot lists, a
partial assign is some of them. The host checks only that every division and part exists before it changes anything;
which combinations are allowed is the platform's policy, not the host's. It replies with `ChangeClanDivisionsResult`
(every part the clan holds after the change) and publishes a new snapshot. Refusals: `NOT_FOUND` (no such clan),
`VALIDATION_FAILED` with reason `UNKNOWN_DIVISION` or `UNKNOWN_PART` and the first offending reference under
`ClanDivisionRefusal.PART`, `COMMAND_EXPIRED`.

## NPC deaths and respawns

The host reports NPC deaths and respawns in the family `npc`; which NPCs it reports (raid and epic bosses, for
example) is its choice, and the NPC kind is never on the wire: the platform takes it from the NPC template.

`NpcDeathEvent` is one death: `npcTemplateId`, the reflection and position, the killer (`killerType` with `killer` for
a character, a pet or summon kill carrying its owner, or `killerNpcTemplateId` for an NPC; the constructor rejects any other pairing), `participants`,
`dropOwner` and the rolled `drops` (`itemTemplateId`, `itemTemplateCount`, `enchantLevel`). Build it in the same death call that hands out the drop, from the same drop-protection
result: `participants[].damage` is only the damage the game counted toward drop-protection (summons summed into their
owner, `0` for a character that took part without counted damage), and `dropOwner` is the character the game gave the
protection to; when a group got it, its party or command channel in `dropOwner` names the group. People are
`CharacterSnapshot`s built at the moment of death. A source that cannot see a field sends `null` (unknown), never an
empty list (none).

`NpcRespawnSnapshotEvent` is the full respawn state of every NPC the host tracks, published on the host's own cadence:
per NPC its `status` (`ALIVE`, `IN_COMBAT`, `DEAD`), its rule `respawn` and, only while `DEAD`, `nextRespawnAt` (the moment
the game rolled) and `windowStartAt` (the start of the current window, only for a rule with a `window`). `NpcRespawnRule` holds exactly one of `delay`
(after death, ISO-8601 such as `PT6H`) or `schedule` (RFC 5545 in UTC: `DTSTART:<UTC>Z` plus one or more `RRULE` lines,
a union), and an optional `window`: the NPC comes back at a random moment in `[base, base + window]`. A host whose
schedule slots carry different windows sends `respawn = null`.

## Chat with the app

Channels, metadata keys and audiences are enums whose names are the wire strings: `ChatChannel` (a channel a build
has but the enum does not name travels as `ChatChannel.unknownToken(rawType)`, `UNKNOWN_<int>`), `ChatMetadataKey`
(the map key is `key()`) and `ChatAudience`. A refusal of `SendChatMessageCommand` writes a
`SendChatMessageRefusalReason` name under `SendChatMessageRefusal.REASON`.

`AppRules.chat().enabled()` switches the chat with the app as a whole: off, the host publishes no game chat and refuses
every `SendChatMessageCommand` from a character with `CHAT_DISABLED`; a command without `senderCharacterId`
(an announcement, a line under a staff name) still goes out. `chat().onlineSendChannels()` and
`chat().offlineSendChannels()` (sets of `ChatChannel`, each `sendableFromApp()`, the offline one also
`sendableOffline()`) list where the app may send while the character is in game and out of it; the host picks the
list by the character's state when the command runs and refuses a channel outside it with `CHANNEL_DISABLED`.
`SendChatMessageCommand.offlineDelivery = false` asks the host to refuse a `WHISPER` to an addressee out of game with
`TARGET_OFFLINE` instead of delivering it to the app only; `null` reads as `true`. On every `WHISPER` the host sets
`SendChatMessageResult.targetInGame`: `true` when the packet went to the addressee's game client, `false` when the
message went to the app only. Such a whisper also carries `ChatMetadataKey.UNDELIVERED = "true"` in its
`ChatMessageEvent`. See [configuration](/adapter/configuration/#app-settings-file) for the `app.chat.*` keys.

## Configuration

No keys of its own.
