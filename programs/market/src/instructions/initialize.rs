use anchor_lang::prelude::*;
use crate::state::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(
        init,
        payer = market_authority,
        space = 8 + std::mem::size_of::<Market>(),
        seeds = [MARKET_SEED, coin_mint.key().as_ref(), pc_mint.key().as_ref()],
        bump
    )]
    pub market: Account<'info, Market>,

    #[account(mut)]
    pub market_authority: Signer<'info>,

    // vaults for users' funds
    #[account(
        init_if_needed, 
        payer = market_authority,
        token::mint = pc_mint,
        token::authority = market,
        token::token_program = token_program,
        seeds = [COLLATERAL_VAULT_SEED, market.key().as_ref()],
        bump
    )]
    pub collateral_vault: Box<InterfaceAccount<'info, TokenAccount>>, // Vaults / accounting mints are stored in a vault to avoid stack overflow (anchor puts them on stack by default)

    #[account(
        init_if_needed, 
        payer = market_authority,
        token::mint = pc_mint,
        token::authority = market,
        token::token_program = token_program,
        seeds = [MARGIN_VAULT_SEED, market.key().as_ref()],
        bump
    )]
    pub margin_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    // market accounting (for longs)
    #[account(
        init_if_needed, 
        payer = market_authority,
        mint::decimals = pc_mint.decimals, 
        mint::authority = market,
        mint::freeze_authority = market,
        seeds = [SHARES_MINT_SEED, market.key().as_ref()],
        bump
    )]
    pub shares_mint: Box<InterfaceAccount<'info, Mint>>,

    // underlying asset data (over which the derivative market is built)
    #[account(constraint = coin_vault.mint == coin_mint.key())]
    pub coin_vault: InterfaceAccount<'info, TokenAccount>,
    pub coin_mint: InterfaceAccount<'info, Mint>,

    #[account(constraint = pc_vault.mint == pc_mint.key())]
    pub pc_vault: InterfaceAccount<'info, TokenAccount>,
    pub pc_mint: InterfaceAccount<'info, Mint>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

impl Initialize<'_> {
    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        let market  = &mut ctx.accounts.market;
        market.market_authority = ctx.accounts.market_authority.key();

        market.coin_vault = ctx.accounts.coin_vault.key();
        market.coin_mint = ctx.accounts.coin_mint.key();

        market.pc_vault = ctx.accounts.pc_vault.key();
        market.pc_mint = ctx.accounts.pc_mint.key();

        market.collateral_vault = ctx.accounts.collateral_vault.key();
        market.margin_vault = ctx.accounts.margin_vault.key();

        market.offset = 0;

        Ok(())
    }
}