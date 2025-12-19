# Asymmetric Perpetuals contracts

On-chain smart contracts for a derivative exchange designed specifically for low-liquidity and asymmetric assets (memecoins) that enables shorting functionality.

## Problem Statement

The memecoin market has found product-market fit in crypto, but lacks a critical trading component: the ability to short assets. Traditional solutions fail because:

- **Low liquidity**: Market makers don't operate in memecoin exchanges
- **High volatility**: Makes traditional lending markets and derivative orderbooks impractical
- **Asymmetry**: Memecoins are widely expected to go to zero, creating an asymmetric market where longs need additional incentives

## Solution Overview

This protocol addresses these challenges through a novel design:

1. **Pooled Long Liquidity**: Long liquidity is bootstrapped in an AMM-style fashion into a single pool that shorts can trade against
2. **Per-Contract Short Positions**: Each short position is an on-chain contract with its own terms
3. **Dynamic Asymmetry Factor**: The system automatically adjusts incentives based on market conditions

## Core Mechanism: Asymmetry Factor

The protocol uses an **asymmetry factor** to provide longs with an additional edge, compensating them for the asymmetric nature of memecoin markets:

```
asymmetryFactor = (shortLiquidity + 1) / longLiquidity * offset
```

Where:
- `shortLiquidity` - Total amount of short liquidity in the market
- `longLiquidity` - Total amount of long liquidity in the market  
- `offset` - Constant set by the first long liquidity provider
- `asymmetryFactor` - The longs' edge multiplier

This factor is locked in when a short contract is created, meaning each contract can have different asymmetry factors depending on when it was opened.

## Funding Rate & Rebalancing

Similar to perpetual futures exchanges, the protocol uses a funding rate mechanism to periodically rebalance funds between longs and shorts based on price movements:

- When price goes **up**: Shorts pay longs (scaled by asymmetry factor)
- When price goes **down**: Longs pay shorts (1:1 ratio)

The funding rate automatically adjusts the asymmetry factor over time:
- Price decreases → Short liquidity increases → Asymmetry factor rises (more incentive for longs)
- Price increases → Long liquidity increases → Asymmetry factor decreases (more incentive for shorts)

This creates a self-balancing market that converges to optimal asymmetry based on supply and demand.

## Features

- **Short memecoins**: Open short positions against pooled long liquidity
- **Provide long liquidity**: Earn funding fees by providing liquidity to the long pool
- **Dynamic pricing**: Asymmetry factor adjusts automatically based on market conditions
- **On-chain contracts**: Each short position is a unique on-chain contract (NFT-like)
- **Periodic rebalancing**: Funding rate mechanism keeps the market balanced

## Tech Stack

- **Blockchain**: Solana
- **Framework**: Anchor
- **Language**: Rust

## Getting Started

### Prerequisites

- Rust (latest stable)
- Solana CLI
- Anchor CLI

### Installation

```bash
# Build the program
anchor build

# Run tests
anchor test
```

### Program Instructions

- `initialize` - Initialize the market
- `provide_liquidity_initial` - Provide initial long liquidity (sets the offset)
- `provide_liquidity` - Add more long liquidity to the pool
- `withdraw_liquidity` - Withdraw long liquidity shares
- `add_contract` - Open a new short position
- `sync_contract` - Update contract with latest funding rate
- `close_contract` - Close a short position

## Limitations

- **Price manipulation risk**: Due to thin liquidity, large holders of the underlying asset could manipulate prices. Mitigated by enabling markets only on migrated coins (e.g., from pump.fun) and smart taker fee selection.
- **Long PNL variability**: Long positions share payoffs ratably across all providers, so individual PNL depends on the current state of all short positions.
