// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;
contract Vault { address public owner; constructor(){owner=msg.sender;} }