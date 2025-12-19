use anchor_lang::prelude::*;
use crate::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface, TransferChecked};

#[derive(Accounts)]
#[instruction(id: u64, margin: u64)]
pub struct AddContract<'info> {
    #[account(
        init,
        payer = user,
        space = 8 + std::mem::size_of::<PerpetualContract>(),
        seeds = [PERPETUAL_CONTRACT_SEED, market.key().as_ref(), user.key().as_ref(), id.to_le_bytes().as_ref()],
        bump
    )]
    pub contract: Account<'info, PerpetualContract>,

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

    // market-related fields
    #[account(
        mut,
        seeds = [MARKET_SEED, coin_mint.key().as_ref(), pc_mint.key().as_ref()],
        bump
    )]
    pub market: Account<'info, Market>,
    #[account(
        mut,
        token::mint = pc_mint,
        token::authority = market,
        seeds = [MARGIN_VAULT_SEED, market.key().as_ref()],
        bump
    )]
    pub margin_vault: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(
        token::mint = pc_mint,
        token::authority = market,
        seeds = [COLLATERAL_VAULT_SEED, market.key().as_ref()],
        bump
    )]
    pub collateral_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    // underlying assets fields
    #[account(constraint = coin_vault.key() == market.coin_vault.key())]
    pub coin_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(constraint = pc_vault.key() == market.pc_vault.key())]
    pub pc_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(constraint = coin_mint.key() == coin_vault.mint.key())]
    pub coin_mint: InterfaceAccount<'info, Mint>,
    #[account(constraint = pc_mint.key() == pc_vault.mint.key())]
    pub pc_mint: InterfaceAccount<'info, Mint>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

impl AddContract<'_> {
    pub fn add_contract(
        ctx: Context<AddContract>,
        id: u64,
        margin: u64,
    ) -> Result<()> {
        require!(margin > 0, ErrorCodeMarket::InvalidMargin);

        msg!("Adding contract with id: {}, margin: {}", id, margin);

        // extract accounts
        let market = &mut ctx.accounts.market;
        let coin_vault = &ctx.accounts.coin_vault;
        let coin_mint = &ctx.accounts.coin_mint;
        let pc_vault = &ctx.accounts.pc_vault;
        let pc_mint = &ctx.accounts.pc_mint;
        let user = &ctx.accounts.user;
        let user_token_account = &ctx.accounts.user_token_account;
        let token_program = &ctx.accounts.token_program;
        let margin_vault = &ctx.accounts.margin_vault;
        let collateral_vault = &ctx.accounts.collateral_vault;
        let contract = &mut ctx.accounts.contract;

        require!(collateral_vault.amount > 0, ErrorCodeMarket::CollateralVaultIsEmpty);

        // transfer cpi accounts
        let transfer_cpi_accounts = TransferChecked {
            from: user_token_account.to_account_info(),
            to: margin_vault.to_account_info(),
            mint: pc_mint.to_account_info(),
            authority: user.to_account_info(),
        };

        // get current leverage factor (before transferring tokens so we are trading against live parameters)
        let leverage_factor = market.leverage_factor(collateral_vault, margin_vault, pc_mint.decimals);

        // charge the user to margin vault
        transfer_tokens(token_program.to_account_info(), transfer_cpi_accounts, margin, pc_mint.decimals, None)?; // converting to lower bit unsigned int 

        // get relevant variables
        let current_price = calculate_current_price(coin_vault.amount, pc_vault.amount, coin_mint.decimals);
        let scalar: u64 = 10u64.pow(pc_mint.decimals.into());

        // compute remaining fields
        let price_shift_threshold = current_price
            .checked_mul(2).unwrap() // 100% shift for leverage factor of 1
            .checked_mul(scalar).unwrap() // scale by decimals
            .checked_div(leverage_factor).unwrap(); // divide by leverage factor to account for asymmetry

        let liquidation_threshold = current_price + price_shift_threshold;

        // log
        msg!("Contract Details: id: {}, margin: {}, entry_price: {}, leverage_factor: {}", id, margin, current_price, leverage_factor);

        // set all fields
        contract.owner = ctx.accounts.user.key();
        contract.margin = margin;
        contract.entry_price = current_price;
        contract.liquidation_threshold = liquidation_threshold;
        contract.asymmetry_parameter = leverage_factor;
        contract.id = id;
        contract.entry_margin = margin;
        contract.last_synced_price = current_price;

        emit!(CreateContractEvent {
            owner: contract.owner,
            id: contract.id,
            entry_margin: contract.entry_margin,
            last_synced_price: contract.last_synced_price,
            asymmetry_parameter: contract.asymmetry_parameter,
            margin: contract.margin,
            entry_price: contract.entry_price,
            liquidation_threshold: contract.liquidation_threshold,
        });

        Ok(())
    }
}

#[event]
pub struct CreateContractEvent {
    pub owner: Pubkey,
    pub id: u64,
    pub margin: u64,
    pub entry_margin: u64,
    pub entry_price: u64,
    pub last_synced_price: u64,
    pub liquidation_threshold: u64,
    pub asymmetry_parameter: u64,
}