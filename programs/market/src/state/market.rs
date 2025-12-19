use anchor_lang::prelude::*;
use anchor_spl::token_interface::{TokenAccount};

pub const MARKET_SEED : &[u8] = b"fluid_perpetual_market";

pub const SHARES_VAULT_SEED : &[u8] = b"shares_vault"; // since longs don't hold per-user contracts, we have to track longs' ownership via shares mechanism
pub const SHARES_MINT_SEED : &[u8] = b"shares_mint"; // since longs don't hold per-user contracts, we have to track longs' ownership via shares mechanism

pub const COLLATERAL_VAULT_SEED : &[u8] = b"collateral_vault";
pub const MARGIN_VAULT_SEED : &[u8] = b"margin_vault";

#[account]
pub struct Market {
    // access control
    pub market_authority: Pubkey,

    // PDA fields (of a price-defining amm)
    pub coin_vault: Pubkey,
    pub pc_vault: Pubkey,

    // mints of vaults we track
    // CHECK: coin_vault.mint == coin_mint && pc_vault.mint == pc_mint 
    pub coin_mint: Pubkey,
    pub pc_mint: Pubkey,

    // market vaults (where users' deposits are kept), balances define the amm perp curve
    pub collateral_vault: Pubkey,
    pub margin_vault: Pubkey,

    // accounting vault (for collateral ownership tracking)
    pub shares_mint: Pubkey,
    
    // amm fields
    pub offset: u64,
}

impl<'info> Market {
    pub fn leverage_factor(&self, collateral_vault: &InterfaceAccount<'info, TokenAccount>, margin_vault: &InterfaceAccount<'info, TokenAccount>, decimals: u8) -> u64 {
        if collateral_vault.amount == 0 {
            return 0;
        }

        msg!("collateral_vault.amount: {}", collateral_vault.amount);
        msg!("margin_vault.amount: {}", margin_vault.amount);
        msg!("decimals: {}", decimals);
        msg!("offset: {}", self.offset);

        let margin_vault_amount = margin_vault.amount as u128;
        let scalar = 10u128.pow(decimals.into());
        let collateral_vault_amount = collateral_vault.amount as u128;
        let offset = self.offset as u128;

        (margin_vault_amount + scalar)
            .checked_mul(offset).unwrap()
            .checked_div(collateral_vault_amount).unwrap()
            .try_into().unwrap()
    }
}