use anchor_lang::prelude::*;
use crate::*;
use anchor_spl::{token_interface::{Mint, MintTo, TokenAccount, TokenInterface, TransferChecked}};

#[derive(Accounts)]
pub struct ProvideLiquidity<'info> {
    // user-related fields
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(
        mut,
        token::mint = pc_mint, // because pc = quote, all contracts are margined with quote tokens (ex: solana, or usdc)
        token::authority = user,
        token::token_program = token_program,
    )]
    pub user_token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        init_if_needed,
        payer = user,
        token::mint = shares_mint,
        token::authority = user,
        seeds = [SHARES_VAULT_SEED, market.key().as_ref(), user.key().as_ref()],
        bump
    )]
    pub user_shares_vault: InterfaceAccount<'info, TokenAccount>,
    
    // market-related fields
    #[account(
        mut,
        seeds = [MARKET_SEED, market.coin_mint.key().as_ref(), pc_mint.key().as_ref()],
        bump
    )]
    pub market: Account<'info, Market>,

    #[account(
        mut,
        token::mint = pc_mint,
        token::authority = market,
        seeds = [COLLATERAL_VAULT_SEED, market.key().as_ref()],
        bump
    )]
    pub collateral_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        mint::decimals = pc_mint.decimals, 
        mint::authority = market,
        mint::freeze_authority = market,
        seeds = [SHARES_MINT_SEED, market.key().as_ref()],
        bump
    )]
    pub shares_mint: Box<InterfaceAccount<'info, Mint>>,

    // underlying assets fields
    #[account(constraint = coin_vault.key() == market.coin_vault.key())]
    pub coin_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(constraint = pc_vault.key() == market.pc_vault.key())]
    pub pc_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(constraint = pc_mint.key() == pc_vault.mint.key())]
    pub pc_mint: InterfaceAccount<'info, Mint>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

impl ProvideLiquidity<'_> {
    pub fn provide_liquidity(
        ctx: Context<ProvideLiquidity>,
        collateral: u64,
    ) -> Result<()> {
        require!(collateral > 0, ErrorCodeMarket::InvalidCollateral);

        // extract accounts
        let market = &mut ctx.accounts.market;
        let coin_vault = &ctx.accounts.coin_vault;
        let pc_vault = &ctx.accounts.pc_vault;
        let pc_mint = &ctx.accounts.pc_mint;
        let user = &ctx.accounts.user;
        let shares_mint = &ctx.accounts.shares_mint;
        let user_token_account = &ctx.accounts.user_token_account;
        let user_shares_vault = &ctx.accounts.user_shares_vault;
        let collateral_vault = &mut ctx.accounts.collateral_vault;
        let token_program = &ctx.accounts.token_program;

        let market_bump = ctx.bumps.market;

        require!(collateral_vault.amount > 0, ErrorCodeMarket::CollateralVaultIsEmpty);

        // Step 1: transfer collateral from a user to collateral vault
        let transfer_collateral_to_vault_cpi_accounts = TransferChecked {
            from: user_token_account.to_account_info(),
            to: collateral_vault.to_account_info(),
            mint: pc_mint.to_account_info(),
            authority: user.to_account_info(),
        };

        // msg!("Debug: vault amount before transfer: {}", collateral_vault.amount);

        transfer_tokens(
            token_program.to_account_info(), 
            transfer_collateral_to_vault_cpi_accounts, 
            collateral, 
            pc_mint.decimals, 
            None
        )?;

        collateral_vault.reload()?;

        msg!("Transferred {} of collateral tokens into the collateral vault", collateral);
        // msg!("Debug: vault amount after transfer: {}", collateral_vault.amount);

        // Compute the fraction the user owns in the collateral pool
        let collateral_vault_amount_after_provision = collateral_vault.amount;
        let scalar = 10_u64.pow(pc_mint.decimals.into());
        let provided_fraction = collateral
            .checked_mul(scalar) // scale by decimals, division eats these
            .unwrap()
            .checked_div(collateral_vault_amount_after_provision) // find proportion of a user-added amount
            .unwrap();
        
        let denominator = scalar.checked_sub(provided_fraction).unwrap();

        // msg!("Debug: provided_fraction: {}, scalar: {}, shares supply: {}",
            // provided_fraction,
            // scalar,
            // shares_mint.supply);

        // TODO: user_shares_to_mint  = fraction * old_supply / (1 - fraction)
        let user_shares_to_mint = provided_fraction
            .checked_mul(shares_mint.supply)
            .unwrap()
            .checked_div(denominator)
            .unwrap();

        // msg!("Debug: collateral after: {}, user_shares_to_mint: {}, collateral: {}", 
        //     collateral_vault_amount_after_provision, 
        //     user_shares_to_mint, 
        //     collateral
        // );

        // Mint the computed fraction to the user.
        let mint_shares_cpi_accounts = MintTo {
            mint: shares_mint.to_account_info(),
            to: user_shares_vault.to_account_info(),
            authority: market.to_account_info(),
        };

        let coin_mint_key = &market.coin_mint;
        let pc_mint_key = &market.pc_mint;

        let market_seeds: &[&[&[u8]]] = &[&[MARKET_SEED, coin_mint_key.as_ref(), pc_mint_key.as_ref(), &[market_bump]]];

        mint_tokens(
            token_program.to_account_info(), 
            mint_shares_cpi_accounts, 
            user_shares_to_mint, 
            Some(market_seeds)
        )?;

        msg!("Minted {} shares to {}", user_shares_to_mint, user.key());

        Ok(())
    }
}
