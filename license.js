const os = require("os");
const crypto = require("crypto");

// 視為虛擬/臨時網卡的名稱關鍵字（新增或移除這些不會影響機器碼）
const VIRTUAL_ADAPTER_PATTERNS = [
  "vethernet", "vether", "vmware", "virtualbox", "vbox", "hyper-v",
  "docker", "wsl", "tap-", "tap0", "vpn", "npcap", "npcap loopback",
  "loopback", "bluetooth", "virbr", "vnet", "vet", "bridge", "tunnel", "tailscale", "zerotier"
];

function isLikelyVirtual(interfaceName) {
  const lower = (interfaceName || "").toLowerCase();
  return VIRTUAL_ADAPTER_PATTERNS.some((p) => lower.includes(p));
}

/** 取得穩定用的 MAC：優先實體網卡，依介面名稱排序取第一個，避免虛擬網卡影響 */
function getStableMac() {
  const networkInterfaces = os.networkInterfaces();
  const candidates = [];

  for (const name of Object.keys(networkInterfaces)) {
    const iface = networkInterfaces[name];
    if (!iface || !Array.isArray(iface)) continue;

    for (const details of iface) {
      if (!details.mac || details.mac === "00:00:00:00:00:00") continue;
      if (details.internal) continue;
      candidates.push({ name, mac: details.mac });
      break;
    }
  }

  const physical = candidates.filter((c) => !isLikelyVirtual(c.name));
  const list = (physical.length > 0 ? physical : candidates).sort((a, b) =>
    a.name.localeCompare(b.name, "en")
  );

  return list.length > 0 ? list[0].mac : "";
}

function getMachineId() {
  try {
    const mac = getStableMac();

    const data = [
      os.platform(),
      os.hostname(),
      os.arch(),
      os.cpus().length,
      os.cpus()[0] ? (os.cpus()[0].model || "").trim() : "",
      mac || "no-mac",
    ].join("|");

    return crypto.createHash("sha256").update(data, "utf8").digest("hex").toUpperCase();
  } catch (e) {
    console.error(e);
    return "UNKNOWN_ID";
  }
}

// 授權設定：允許的機器 ID 與過期時間列表 (格式: "MachineID,YYYY-MM-DD")
const CONFIG = {
  ALLOWED_KEYS: [
    "ALL,2026-02-15",
    "4B72DE871BFDF6739CF84FA83D1877217B02FD715305A4846402020DD1883231,2026-12-31",
    "0539ff550965dd359e6110a02af63908be34083c37d700e338ab4976b5f946fb,2026-02-14",
  ],
};

function checkLicense() {
  const id = getMachineId();
  const hadMachineIdInList = CONFIG.ALLOWED_KEYS.some((key) => key.startsWith(id));

  console.log("\n==================================================");

  let licenseEntry = CONFIG.ALLOWED_KEYS.find((key) => key.startsWith(id));

  if (licenseEntry) {
    const [, expireDateStr] = licenseEntry.split(",");
    if (expireDateStr) {
      const expire = new Date(expireDateStr + "T23:59:59");
      if (new Date() <= expire) {
        console.log(`[License] 驗證成功! (有效期限至 ${expireDateStr})`);
        console.log("==================================================\n");
        return true;
      }
    }
  }

  licenseEntry = CONFIG.ALLOWED_KEYS.find((key) => key.startsWith("ALL"));
  if (licenseEntry) {
    const [, expireDateStr] = licenseEntry.split(",");
    if (expireDateStr) {
      const expire = new Date(expireDateStr + "T23:59:59");
      if (new Date() <= expire) {
        console.log(`[License] 機器碼授權已過期，改為試用版授權`);
        console.log(`[License] 驗證成功! (試用期限至 ${expireDateStr})`);
        console.log("==================================================\n");
        return true;
      }
    }
  }

  const needRemind = !licenseEntry || !hadMachineIdInList;
  let errorTitle;
  if (licenseEntry) {
    errorTitle = hadMachineIdInList
      ? "授權已過期!"
      : "試用版已過期，且此機器從未註冊!";
  } else {
    errorTitle = "此機器 ID 未經核准! (Not Authorized)";
  }
  console.error(`[License] 錯誤: ${errorTitle}`);
  if (needRemind) {
    console.error(`請將此機器 ID 提供給管理員以進行核准: ${id}`);
    console.error(`加入 Discord 伺服器以獲取授權: https://discord.gg/6HpwUsPYbj`);
  }
  console.log("==================================================\n");
  return false;
}

module.exports = {
  getMachineId,
  checkLicense,
  getStableMac,
  CONFIG,
};
