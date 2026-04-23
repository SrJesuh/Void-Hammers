import { world, system, Direction } from "@minecraft/server";

// NIVEL DE MINERIA PARA LOS MARTILLOS //
const HAMMER_HARVEST_LEVEL = {
   "void:copper_hammer":    1,
   "void:gold_hammer":      1,
   "void:iron_hammer":      2,
   "void:diamond_hammer":   3,
   "void:netherite_hammer": 3,
};

// LISTA BLANCA UNIFICADA — bloque central Y bloque de relleno //
const ALLOWED_BLOCKS = new Set([

   // Piedras base //
   "minecraft:stone",
   "minecraft:cobblestone",
   "minecraft:granite",
   "minecraft:diorite",
   "minecraft:andesite",
   "minecraft:tuff",
   "minecraft:calcite",
   "minecraft:gravel",
   "minecraft:sand",
   "minecraft:dirt",
   "minecraft:grass_block",
   "minecraft:netherrack",
   "minecraft:basalt",
   "minecraft:smooth_basalt",
   "minecraft:blackstone",
   "minecraft:end_stone",

   // Deepslate //
   "minecraft:deepslate",
   "minecraft:cobbled_deepslate",
   "minecraft:cobbled_deepslate_slab",
   "minecraft:cobbled_deepslate_stairs",
   "minecraft:cobbled_deepslate_wall",
   "minecraft:polished_deepslate",
   "minecraft:polished_deepslate_slab",
   "minecraft:polished_deepslate_stairs",
   "minecraft:polished_deepslate_wall",
   "minecraft:chiseled_deepslate",
   "minecraft:deepslate_bricks",
   "minecraft:deepslate_brick_slab",
   "minecraft:deepslate_brick_stairs",
   "minecraft:deepslate_brick_wall",
   "minecraft:cracked_deepslate_bricks",
   "minecraft:deepslate_tiles",
   "minecraft:deepslate_tile_slab",
   "minecraft:deepslate_tile_stairs",
   "minecraft:deepslate_tile_wall",
   "minecraft:cracked_deepslate_tiles",
   "minecraft:infested_deepslate",
   "minecraft:reinforced_deepslate",

   // Minerales //
   "minecraft:coal_ore",
   "minecraft:copper_ore",
   "minecraft:iron_ore",
   "minecraft:gold_ore",
   "minecraft:redstone_ore",
   "minecraft:lit_redstone_ore",
   "minecraft:lapis_ore",
   "minecraft:diamond_ore",
   "minecraft:emerald_ore",

   // Minerales Deepslate //
   "minecraft:deepslate_coal_ore",
   "minecraft:deepslate_copper_ore",
   "minecraft:deepslate_iron_ore",
   "minecraft:deepslate_gold_ore",
   "minecraft:deepslate_redstone_ore",
   "minecraft:deepslate_lit_redstone_ore",
   "minecraft:deepslate_lapis_ore",
   "minecraft:deepslate_diamond_ore",
   "minecraft:deepslate_emerald_ore",

   // Minerales del Nether //
   "minecraft:nether_gold_ore",
   "minecraft:nether_quartz_ore",

   // Bloques duros //
   "minecraft:ancient_debris",
   "minecraft:obsidian",
   "minecraft:crying_obsidian",
]);

// NIVEL REQUERIDO POR ORE //
const ORE_HARVEST_LEVEL = {

   "minecraft:coal_ore":                1,
   "minecraft:deepslate_coal_ore":      1,

   "minecraft:copper_ore":              1,
   "minecraft:deepslate_copper_ore":    1,

   "minecraft:iron_ore":                1,
   "minecraft:deepslate_iron_ore":      1,

   "minecraft:gold_ore":                1,
   "minecraft:deepslate_gold_ore":      1,

   "minecraft:lapis_ore":               1,
   "minecraft:deepslate_lapis_ore":     1,

   "minecraft:nether_gold_ore":         1,
   "minecraft:nether_quartz_ore":       1,

   "minecraft:redstone_ore":            2,
   "minecraft:deepslate_redstone_ore":  2,

   "minecraft:diamond_ore":             2,
   "minecraft:deepslate_diamond_ore":   2,

   "minecraft:emerald_ore":             2,
   "minecraft:deepslate_emerald_ore":   2,

   "minecraft:ancient_debris":          3,
};

const ALL_ORES     = new Set(Object.keys(ORE_HARVEST_LEVEL));
const HAMMER_ITEMS = new Set(Object.keys(HAMMER_HARVEST_LEVEL));

// TAG DE ADMIN PARA DEBUG //
const ADMIN_TAG = "void-admin_12175";

const isAdmin = (player) => player.hasTag(ADMIN_TAG);

const debugMsg = (player, msg) => {
   if (isAdmin(player)) player.sendMessage(`§7[DEBUG] ${msg}`);
};

// MAPA TEMPORAL beforeEvents -> afterEvents //
const pendingData = new Map();

// OFFSETS 3x3 SEGÚN CARA DEL BLOQUE //
function get3x3Offsets(blockFace) {
   switch (blockFace) {
      case Direction.North:
      case Direction.South:
         return [
            { x: -1, y:  1, z: 0 }, { x: 0, y:  1, z: 0 }, { x: 1, y:  1, z: 0 },
            { x: -1, y:  0, z: 0 },                          { x: 1, y:  0, z: 0 },
            { x: -1, y: -1, z: 0 }, { x: 0, y: -1, z: 0 }, { x: 1, y: -1, z: 0 },
         ];
      case Direction.East:
      case Direction.West:
         return [
            { x: 0, y:  1, z: -1 }, { x: 0, y:  1, z: 0 }, { x: 0, y:  1, z: 1 },
            { x: 0, y:  0, z: -1 },                          { x: 0, y:  0, z: 1 },
            { x: 0, y: -1, z: -1 }, { x: 0, y: -1, z: 0 }, { x: 0, y: -1, z: 1 },
         ];
      default:
         return [];
   }
}

// Tajazo horizontal (agachado o cara Up/Down) //
function getSlashOffsets() {
   return [
      { x: -1, y: 0, z: -1 }, { x: 0, y: 0, z: -1 }, { x: 1, y: 0, z: -1 },
      { x: -1, y: 0, z:  0 },                          { x: 1, y: 0, z:  0 },
      { x: -1, y: 0, z:  1 }, { x: 0, y: 0, z:  1 }, { x: 1, y: 0, z:  1 },
   ];
}

// ── DURABILIDAD ───────────────────────────────────────────────
function applyHammerDurability(player, extraBlocks) {
   try {
      const equip = player.getComponent("equippable");
      if (!equip) return;

      const item = equip.getEquipment("Mainhand");
      if (!item) return;

      const durability = item.getComponent("durability");
      if (!durability) return;

      const unbreakingLevel = item.enchantments?.hasEnchantment("unbreaking")
         ? item.enchantments.getEnchantment("unbreaking").level
         : 0;

      let damage = 0;
      for (let i = 0; i < extraBlocks; i++) {
         if (Math.random() < 1 / (unbreakingLevel + 1)) damage++;
      }

      const newDamage = Math.min(durability.damage + damage, durability.maxDurability);
      durability.damage = newDamage;

      if (newDamage >= durability.maxDurability) {
         equip.setEquipment("Mainhand", undefined);
         const { x, y, z } = player.location;
         player.dimension.runCommand(
            `playsound random.break @a[x=${Math.floor(x)},y=${Math.floor(y)},z=${Math.floor(z)},r=10]`
         );
      } else {
         equip.setEquipment("Mainhand", item);
      }
   } catch (e) {
      console.warn("[VoidHammers] durability error:", e);
   }
}

// Capturar datos del bloque //
world.beforeEvents.playerBreakBlock.subscribe((event) => {
   const { block, player } = event;

   const equip = player.getComponent("equippable");
   if (!equip) return;

   const heldItem = equip.getEquipment("Mainhand");
   if (!heldItem || !HAMMER_ITEMS.has(heldItem.typeId)) return;

   if (!ALLOWED_BLOCKS.has(block.typeId)) return;

   pendingData.set(player.id, {
      hammerId: heldItem.typeId,
   });
});

// Aplicar 3x3 //
world.afterEvents.playerBreakBlock.subscribe((event) => {
   const { player, block, brokenBlockPermutation } = event;

   if (!player) return;

   const pending = pendingData.get(player.id);
   if (!pending) return;
   pendingData.delete(player.id);

   if (!ALLOWED_BLOCKS.has(brokenBlockPermutation.type.id)) return;

   const hammerLevel = HAMMER_HARVEST_LEVEL[pending.hammerId] ?? 0;
   const { x: cx, y: cy, z: cz } = block.location;

   const hit = player.getBlockFromViewDirection({ maxDistance: 8 });
   const face = hit?.face ?? null;

   const isLateralFace = (
      face === Direction.North ||
      face === Direction.South ||
      face === Direction.East  ||
      face === Direction.West
   );

   const useVertical = !player.isSneaking && isLateralFace;
   const offsets = useVertical ? get3x3Offsets(face) : getSlashOffsets();

   debugMsg(player,
      `§eFace: §b${face} §e| Sneaking: §b${player.isSneaking} §e| Lateral: §b${isLateralFace} §e| Modo: §a${useVertical ? "VERTICAL" : "TAJAZO"}`
   );

   const dimension = player.dimension;
   let extraBroken = 0;

   system.run(() => {
      for (const { x: ox, y: oy, z: oz } of offsets) {
         const nx = cx + ox;
         const ny = cy + oy;
         const nz = cz + oz;

         if (ny < dimension.heightRange.min || ny > dimension.heightRange.max) continue;

         let target;
         try { target = dimension.getBlock({ x: nx, y: ny, z: nz }); }
         catch { continue; }
         if (!target) continue;

         const targetType = target.typeId;

         if (ALL_ORES.has(targetType)) {
            if (hammerLevel < ORE_HARVEST_LEVEL[targetType]) continue;
         } else if (!ALLOWED_BLOCKS.has(targetType)) {
            continue;
         }

         try {
            dimension.runCommand(`setblock ${nx} ${ny} ${nz} air destroy`);
            extraBroken++;
         } catch (e) {
            console.warn("[VoidHammers] setblock error:", e);
         }
      }

      debugMsg(player, `§eBloques extra rotos: §b${extraBroken}`);

      if (extraBroken > 0) {
         system.runTimeout(() => applyHammerDurability(player, extraBroken), 1);
      }
   });
});

// Actionbar de debug solo para admins //
system.runInterval(() => {
   for (const player of world.getPlayers()) {
      if (!isAdmin(player)) continue;
      const hit = player.getBlockFromViewDirection({ maxDistance: 6 });
      const face = hit ? hit.face : "---";
      player.onScreenDisplay.setActionBar(`§7[ADMIN] Cara: §b${face}`);
   }
}, 5);

// INICIO //
world.afterEvents.worldInitialize.subscribe(() => {
   console.log(
      `[VoidHammers] OK — Martillos: ${HAMMER_ITEMS.size} | ` +
      `Bloques permitidos: ${ALLOWED_BLOCKS.size} | ` +
      `Ores: ${ALL_ORES.size}`
   );
});