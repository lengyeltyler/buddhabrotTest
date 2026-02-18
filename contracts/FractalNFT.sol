// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/utils/Base64.sol";
import "@openzeppelin/contracts/utils/Strings.sol";

contract BuddhabrotOnChain is ERC721 {
    using Strings for uint256;
    string private _jsLogic; // For local testing, we store in a string. Use SSTORE2 for Mainnet.
    uint256 private _nextTokenId = 1;

    constructor(string memory jsCode) ERC721("OnChainBuddhabrot", "BHP") {
        _jsLogic = jsCode;
    }

    function mint(address to) external {
        _safeMint(to, _nextTokenId++);
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        string memory seed = uint256(keccak256(abi.encodePacked(tokenId))).toString();
        
        string memory html = string(abi.encodePacked(
            "data:text/html;base64,",
            Base64.encode(bytes(abi.encodePacked(
                "<html><body style='margin:0;background:#000;display:flex;justify-content:center;align-items:center;'>",
                "<canvas id='c' width='420' height='420'></canvas>",
                "<script>const seed='", seed, "';", _jsLogic, "</script></body></html>"
            )))
        ));

        return string(abi.encodePacked(
            "data:application/json;base64,",
            Base64.encode(bytes(abi.encodePacked(
                '{"name":"Fractal #', tokenId.toString(), 
                '","image_data":"', html, '"}'
            )))
        ));
    }
}
