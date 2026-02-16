const fs = require("fs");
const fsp = require("fs").promises;
const litematicPrinter = require("../lib/litematicPrinter");
const sleep = (delay) => new Promise((resolve) => setTimeout(resolve, delay));

let logger, bot_id, bot;

const default_building_cfg = {
  schematic: {
    filename: "example.nbt",
    placementPoint_x: 0,
    placementPoint_y: 100,
    placementPoint_z: 0,
  },
  materialsMode: "station",
  station: "buildingStation.json",
};

let building_global_cfg = {
  schematic_folder: "schematics/",
};

async function readConfig(file) {
  const raw = await fsp.readFile(file);
  return JSON.parse(raw);
}

async function saveConfig(path, data) {
  await fsp.writeFile(path, JSON.stringify(data, null, "\t"));
}

function taskreply(task, mc_msg, console_msg) {
  switch (task.source) {
    case "minecraft-dm":
      bot.chat(`/m ${task.minecraftUser} ${mc_msg}`);
      break;
    case "console":
      console.log(console_msg);
      break;
    default:
      break;
  }
}

const autoBuild = {
  identifier: ["build", "lp", "autobuild"],
  cmd: [
    {
      name: "設定投影與放置點",
      identifier: ["set"],
      execute: lp_set,
      vaild: true,
      longRunning: false,
      permissionRequre: 0,
    },
    {
      name: "開始自動建造",
      identifier: ["build", "b", "start"],
      execute: lp_build,
      vaild: true,
      longRunning: true,
      permissionRequre: 0,
    },
    {
      name: "建造進度查詢",
      identifier: ["info", "i"],
      execute: lp_info,
      vaild: true,
      longRunning: false,
      permissionRequre: 0,
    },
    {
      name: "暫停建造",
      identifier: ["pause", "p"],
      execute: lp_pause,
      vaild: true,
      longRunning: false,
      permissionRequre: 0,
    },
    {
      name: "繼續建造",
      identifier: ["resume", "r"],
      execute: lp_resume,
      vaild: true,
      longRunning: false,
      permissionRequre: 0,
    },
    {
      name: "停止建造",
      identifier: ["stop", "s"],
      execute: lp_stop,
      vaild: true,
      longRunning: false,
      permissionRequre: 0,
    },
  ],
  async init(bott, user_id, lg) {
    logger = lg;
    bot_id = user_id;
    bot = bott;
    const configDir = `${process.cwd()}/config/${bot_id}`;
    const globalDir = `${process.cwd()}/config/global`;
    if (!fs.existsSync(configDir)) fs.mkdirSync(configDir, { recursive: true });
    if (!fs.existsSync(globalDir)) fs.mkdirSync(globalDir, { recursive: true });

    const cfgPath = `${configDir}/building.json`;
    const globalPath = `${globalDir}/building.json`;
    if (!fs.existsSync(cfgPath)) {
      logger(true, "INFO", process.argv[2], "建立 building.json 預設設定");
      await saveConfig(cfgPath, default_building_cfg);
    }
    if (!fs.existsSync(globalPath)) {
      logger(true, "INFO", process.argv[2], "建立 global/building.json");
      await saveConfig(globalPath, building_global_cfg);
    } else {
      try {
        building_global_cfg = await readConfig(globalPath);
      } catch (e) {
        logger(true, "ERROR", process.argv[2], `global/building.json 讀取失敗: ${e.message}`);
      }
    }
  },
};

async function lp_set(task) {
  const cfgPath = `${process.cwd()}/config/${bot_id}/building.json`;
  let cfg = await readConfig(cfgPath);
  const filename = task.content[2];
  if (!filename) {
    taskreply(task, "&c用法: build set <檔名> <x> <y> <z>", "用法: build set <檔名> <x> <y> <z>");
    return;
  }
  const folder = building_global_cfg.schematic_folder || "";
  if (!fs.existsSync(folder + filename)) {
    taskreply(
      task,
      `&c未發現投影 &7${filename}`,
      `未發現投影: ${folder}${filename}`
    );
    return;
  }
  cfg.schematic.filename = filename;
  cfg.schematic.placementPoint_x = parseInt(task.content[3], 10) || 0;
  cfg.schematic.placementPoint_y = parseInt(task.content[4], 10) || 100;
  cfg.schematic.placementPoint_z = parseInt(task.content[5], 10) || 0;
  await saveConfig(cfgPath, cfg);
  taskreply(
    task,
    `&a建造設定已更新 &7${filename} &a@ (&7${cfg.schematic.placementPoint_x}, ${cfg.schematic.placementPoint_y}, ${cfg.schematic.placementPoint_z}&a)`,
    `建造設定已更新: ${filename} @ (${cfg.schematic.placementPoint_x}, ${cfg.schematic.placementPoint_y}, ${cfg.schematic.placementPoint_z})`
  );
}

async function lp_build(task) {
  const cfgPath = `${process.cwd()}/config/${bot_id}/building.json`;
  let lp_build_cfg_cache = await readConfig(cfgPath);
  lp_build_cfg_cache.schematic.folder = building_global_cfg.schematic_folder || "";
  lp_build_cfg_cache.bot_id = bot_id;
  lp_build_cfg_cache.server = bot.botinfo?.server;

  if (lp_build_cfg_cache.server === undefined || lp_build_cfg_cache.server === -1) {
    taskreply(task, "&c分流讀取失敗 請重試", "分流讀取失敗 請重試");
    return;
  }

  const fullPath = lp_build_cfg_cache.schematic.folder + lp_build_cfg_cache.schematic.filename;
  if (!fs.existsSync(fullPath)) {
    taskreply(task, `&c未發現投影 &7${lp_build_cfg_cache.schematic.filename}`, `未發現: ${fullPath}`);
    return;
  }

  logger(true, "INFO", process.argv[2], `開始自動建造: ${lp_build_cfg_cache.schematic.filename}`);
  try {
    await litematicPrinter.build_file(task, bot, litematicPrinter.model_building, lp_build_cfg_cache);
    const pq = await litematicPrinter.progress_query(task, bot);
    const useTime = pq.endTime > 0 ? (pq.endTime - pq.startTime) / 1000 : 0;
    if (useTime > 0) {
      const h = Math.floor(useTime / 3600);
      const m = Math.floor((useTime % 3600) / 60);
      const s = Math.floor(useTime % 60);
      console.log(`消耗時間 ${h} h ${m} m ${s} s`);
    }
  } catch (e) {
    logger(true, "ERROR", process.argv[2], `自動建造錯誤: ${e?.message || e}`);
    taskreply(task, `&c建造過程發生錯誤`, `建造錯誤: ${e?.message || e}`);
  }
}

async function lp_info(task) {
  const cfgPath = `${process.cwd()}/config/${bot_id}/building.json`;
  const cfg = await readConfig(cfgPath);
  const pq = await litematicPrinter.progress_query(task, bot);
  const total = pq.totalBlocks || 1;
  const placed = pq.placedBlock ?? 0;
  const prog = ((placed / total) * 100).toFixed(1);
  const msg = `${cfg.schematic.filename} 進度 ${prog}% (${placed}/${total})`;
  taskreply(task, `&7[&bLP&7] &a${msg}`, msg);
}

async function lp_pause(task) {
  litematicPrinter.pause(true);
  taskreply(task, "&7[&bLP&7] &e已暫停建造", "已暫停建造");
}

async function lp_resume(task) {
  litematicPrinter.resume();
  taskreply(task, "&7[&bLP&7] &a已繼續建造", "已繼續建造");
}

async function lp_stop(task) {
  litematicPrinter.stop(task);
  taskreply(task, "&7[&bLP&7] &c已停止建造", "已停止建造");
}

module.exports = autoBuild;
