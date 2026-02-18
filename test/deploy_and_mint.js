const { expect } = require("chai");
const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");

function minifyJs(source) {
  return source
    .replace(/\/\/.*$/gm, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([=+\-*/%<>!?:;,{}()[\]|&])\s*/g, "$1")
    .trim();
}

function escapeForSingleQuotedString(source) {
  return source.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function hashSeed(str, salt) {
  let h = (2166136261 ^ salt) >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deriveTraitsFromSeed(seed) {
  const h1 = hashSeed(seed, 0);
  const h2 = hashSeed(seed, 0x9e3779b9);
  const h3 = hashSeed(seed, 0x85ebca6b);

  const bailoutBand = (h1 + h2) % 3;
  const bailoutRand = h2 / 4294967295;
  const bailout = bailoutBand === 0
    ? 2 + bailoutRand * 98
    : bailoutBand === 1
      ? 100 + bailoutRand * 4900
      : 5000 + bailoutRand * 15000;
  const maxIterations = 200 + (h2 % 1801);

  const redLimit = 120 + (h1 % Math.max(1, maxIterations - 119));
  const greenCap = Math.max(80, Math.floor(maxIterations * 0.72));
  const greenLimit = 60 + (h2 % Math.max(1, greenCap - 59));
  const blueCap = Math.max(40, Math.floor(maxIterations * 0.5));
  const blueLimit = 35 + (h3 % Math.max(1, blueCap - 34));

  const redGain = 0.8 + ((h2 >>> 9) % 160) / 100;
  const greenGain = 0.8 + ((h3 >>> 11) % 160) / 100;
  const blueGain = 0.8 + ((h1 >>> 13) % 160) / 100;

  return {
    bailoutBand,
    bailout,
    maxIterations,
    redLimit,
    greenLimit,
    blueLimit,
    redGain,
    greenGain,
    blueGain
  };
}

function describeBailout(bailout) {
  if (bailout < 100) return "Low Bailout";
  if (bailout > 5000) return "High Bailout";
  return "Mid Bailout";
}

function dominantNebula(traits) {
  const channels = [
    { name: "Red", score: traits.redLimit * traits.redGain },
    { name: "Green", score: traits.greenLimit * traits.greenGain },
    { name: "Blue", score: traits.blueLimit * traits.blueGain }
  ];
  channels.sort((a, b) => b.score - a.score);
  return `${channels[0].name}-dominant Nebula`;
}

function formatUsdFromGas(gasUsed, gasPriceWei, ethPriceUsd) {
  const weiCost = gasUsed * gasPriceWei;
  const ethCost = parseFloat(ethers.formatEther(weiCost));
  return (ethCost * ethPriceUsd).toFixed(2);
}

async function fetchCurrentMainnetPricing() {
  let gasPriceWei;
  const gasRpcEndpoints = [
    "https://eth.llamarpc.com",
    "https://ethereum-rpc.publicnode.com"
  ];

  for (const rpcUrl of gasRpcEndpoints) {
    const resp = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "eth_gasPrice",
        params: [],
        id: 1
      })
    });

    if (!resp.ok) continue;
    const payload = await resp.json();
    if (payload?.result) {
      gasPriceWei = BigInt(payload.result);
      break;
    }
  }

  if (!gasPriceWei) {
    throw new Error("Unable to fetch live Mainnet gas price");
  }

  let ethPriceUsd;
  const ethUsdSources = [
    {
      url: "https://api.coinbase.com/v2/prices/ETH-USD/spot",
      parse: (json) => Number(json?.data?.amount)
    },
    {
      url: "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd",
      parse: (json) => Number(json?.ethereum?.usd)
    }
  ];

  for (const source of ethUsdSources) {
    const resp = await fetch(source.url);
    if (!resp.ok) continue;
    const payload = await resp.json();
    const maybe = source.parse(payload);
    if (Number.isFinite(maybe) && maybe > 0) {
      ethPriceUsd = maybe;
      break;
    }
  }

  if (!ethPriceUsd) {
    throw new Error("Unable to fetch live ETH/USD spot price");
  }

  return { gasPriceWei, ethPriceUsd };
}

function decodeDataUrl(dataUrl, prefix) {
  expect(dataUrl.startsWith(prefix)).to.equal(true);
  const base64Payload = dataUrl.slice(prefix.length);
  return Buffer.from(base64Payload, "base64").toString("utf8");
}

describe("BuddhabrotOnChain deploy + mint + export", function () {
  it("deploys contract, mints 5 tokens, writes HTML outputs, and prints gas/traits", async function () {
    const [, recipient] = await ethers.getSigners();
    const rendererPath = path.resolve(__dirname, "../buddhabrot.js");
    const rendererSource = fs.readFileSync(rendererPath, "utf8");
    const minifiedRenderer = minifyJs(rendererSource);
    const escapedRendererLiteral = escapeForSingleQuotedString(minifiedRenderer);
    const { gasPriceWei, ethPriceUsd } = await fetchCurrentMainnetPricing();
    const gasPriceGwei = Number(gasPriceWei) / 1e9;
    const fetchedAt = new Date().toISOString();

    expect(escapedRendererLiteral.length).to.be.greaterThan(0);

    const BuddhabrotOnChain = await ethers.getContractFactory("BuddhabrotOnChain");
    const nft = await BuddhabrotOnChain.deploy(minifiedRenderer);
    await nft.waitForDeployment();
    const deploymentReceipt = await nft.deploymentTransaction().wait();
    const deploymentGasUsed = deploymentReceipt.gasUsed;

    let mintGasUsed = 0n;
    for (let i = 0; i < 5; i++) {
      const mintReceipt = await (await nft.mint(recipient.address)).wait();
      if (i === 0) mintGasUsed = mintReceipt.gasUsed;
    }

    for (let tokenId = 1; tokenId <= 5; tokenId++) {
      expect(await nft.ownerOf(tokenId)).to.equal(recipient.address);
    }

    const outputDir = path.resolve(__dirname, "../test_results");
    fs.mkdirSync(outputDir, { recursive: true });

    const tokenUris = [];
    for (let tokenId = 1; tokenId <= 5; tokenId++) {
      const tokenUri = await nft.tokenURI(tokenId);
      tokenUris.push(tokenUri);

      const metadataJson = decodeDataUrl(tokenUri, "data:application/json;base64,");
      const metadata = JSON.parse(metadataJson);
      const html = decodeDataUrl(metadata.image_data, "data:text/html;base64,");

      fs.writeFileSync(
        path.join(outputDir, `output_${tokenId}.html`),
        html,
        "utf8"
      );

      const seed = BigInt(
        ethers.solidityPackedKeccak256(["uint256"], [tokenId])
      ).toString();
      const traits = deriveTraitsFromSeed(seed);
      console.log(
        `Token ${tokenId}: ${describeBailout(traits.bailout)}, ${dominantNebula(
          traits
        )} (bailout=${traits.bailout.toFixed(2)}, maxIterations=${traits.maxIterations}, RGB limits=${traits.redLimit}/${traits.greenLimit}/${traits.blueLimit})`
      );
    }

    expect(new Set(tokenUris).size).to.equal(5);
    expect(await nft.tokenURI(1)).to.equal(tokenUris[0]);

    console.log(`Minified Renderer Length: ${minifiedRenderer.length} chars`);
    console.log(`Deployment Gas Used: ${deploymentGasUsed.toString()}`);
    console.log(`Mint Gas Used (single): ${mintGasUsed.toString()}`);
    console.log(`Pricing Snapshot (UTC): ${fetchedAt}`);
    console.log(
      `Live Mainnet Inputs: ${gasPriceGwei.toFixed(3)} Gwei, $${ethPriceUsd.toFixed(2)}/ETH`
    );
    console.log(
      `Estimated Mainnet Deployment Cost: $${formatUsdFromGas(
        deploymentGasUsed,
        gasPriceWei,
        ethPriceUsd
      )}`
    );
    console.log(
      `Estimated Mainnet Mint Cost: $${formatUsdFromGas(
        mintGasUsed,
        gasPriceWei,
        ethPriceUsd
      )}`
    );
  });
});
