# 100% On-Chain Buddhabrot NFT

This project renders a deterministic Buddhabrot fractal directly from Ethereum metadata.

## How it Works
1. **The Seed**: Generated on-chain via `keccak256(tokenId)`.
2. **The Logic**: A minified JavaScript renderer stored in the contract.
3. **The Rendering**: When a wallet views the NFT, the contract provides an HTML/Canvas payload. The user's GPU iterates the fractal.

## Local Setup
1. Install [Hardhat](https://hardhat.org/) or [Foundry](https://book.getfoundry.sh/).
2. Run `npm install @openzeppelin/contracts`.
3. Deploy the contract using the minified version of `buddhabrot.js` as the constructor argument.
4. Call `tokenURI(1)` and paste the resulting `data:application/json` string into your browser.

## Optimization Notes
* For Mainnet deployment, use **SSTORE2** to store the JS logic to save ~70% on deployment gas.
* The script uses an **LCG (Linear Congruential Generator)** to ensure that the "random" points chosen for the fractal are the same every time the NFT is loaded.