use crate::*;
use anchor_spl::token_interface::{self, TransferChecked, MintTo, Burn};

// Computes the profit or loss (delta) of a perpetual contract based on the current price.
// Returned value positive = contract gained profit
// Returned value negative = contract incurred a loss
// CONTRACT: returned delta can be no larger (absolute value) than margin in a contract
pub fn compute_contract_delta(contract: &PerpetualContract, current_price: u64, decimals: u8) -> i64 {
    let current_price = current_price as i64;
    let entry_price = contract.entry_price as i64;
    let entry_margin = contract.entry_margin as u128;
    let margin = contract.margin as u128;
    let asymmetry_parameter = contract.asymmetry_parameter as u128;
    let last_synced_price = contract.last_synced_price as i64;
    
    let scalar: u128 = 10u128.pow(decimals.into());
    let hundred: u128 = scalar.checked_mul(100).unwrap();

    // let current_price_scaled = current_price.checked_mul(scalar as i64).unwrap();
    let price_difference_against_last_synced_price = current_price
        .checked_sub(last_synced_price).unwrap();

    let price_difference_against_last_synced_price_scaled = price_difference_against_last_synced_price
        .checked_mul(scalar as i64).unwrap();

    let percentage_difference = price_difference_against_last_synced_price_scaled
        .checked_div(entry_price).unwrap();

    msg!("Computing delta for contract: {}", contract);
    msg!("Current price: {}", current_price);
    msg!("Entry price: {}", entry_price);
    msg!("Margin: {}", margin);
    msg!("Asymmetry parameter: {}", asymmetry_parameter);
    msg!("Percentage difference: {}", percentage_difference);
    msg!("Last synced price: {}", last_synced_price);
    msg!("Price difference against last synced price: {}", price_difference_against_last_synced_price);

    // delta logic
    // - price goes up: a contract pays (percentage_difference * asymmetry_parameter)% * contract.margin
    // - price goes down: a contract is paid percentage_difference % * contract.margin 
    // let abs_price_diff = current_price.checked_sub(entry_price).unwrap().abs();
    // price went down, longs pay 1x to shorts
    // computation performed on u128 to avoid overflows
    let absolute_percentage_difference: u128 = percentage_difference.abs().try_into().unwrap();
    if percentage_difference <= 0 { // contract profits (or nothing happens in 0 case)
        let multiple: u128 = absolute_percentage_difference.checked_mul(entry_margin).unwrap();
        let delta: i64 = multiple
            .checked_div(scalar).unwrap()
            .try_into().unwrap();
        delta
    } else { // price went up, contract loses
        let amplified_percentage_difference_scaled = absolute_percentage_difference
            .checked_mul(asymmetry_parameter).unwrap();

        msg!("Amplified percentage difference scaled: {}", amplified_percentage_difference_scaled);
        let amplified_percentage_difference = amplified_percentage_difference_scaled
            .checked_div(scalar).unwrap();

        msg!("Amplified percentage difference: {}", amplified_percentage_difference);

        let absolute_loss = amplified_percentage_difference
            .checked_mul(entry_margin).unwrap()
            .checked_div(scalar).unwrap();

        msg!("Absolute loss: {}", absolute_loss);


        // negates to indicate that this is a loss
        -(std::cmp::min(margin as i64, absolute_loss as i64))
    }
}

// Calculates the current price of the pool
// Coin = base asset
// PC = quote asset
// Returns the current price for one coin in pc (with pc decimals)
pub fn calculate_current_price(
    coin_balance: u64,
    pc_balance: u64, 
    coin_decimals: u8
) -> u64 {
    let coin_no_decimals = coin_balance / (10_u64.pow(coin_decimals.into()));
    pc_balance / coin_no_decimals
}

pub fn transfer_tokens<'info>(token_program: AccountInfo<'info>, accounts: TransferChecked<'info>, amount: u64, decimals: u8, signer_seeds: Option<&[&[&[u8]]]>) -> Result<()>{
    let mut transfer_cpi_context = CpiContext::new(token_program, accounts);
    if let Some(signer_seeds) = signer_seeds {
        transfer_cpi_context = transfer_cpi_context.with_signer(signer_seeds);
    }
    token_interface::transfer_checked(transfer_cpi_context, amount, decimals)
}

pub fn mint_tokens<'info>(token_program: AccountInfo<'info>, accounts: MintTo<'info>, amount: u64, signer_seeds: Option<&[&[&[u8]]]>) -> Result<()>{
    let mut mint_cpi_context = CpiContext::new(token_program, accounts);
    if let Some(signer_seeds) = signer_seeds {
        mint_cpi_context = mint_cpi_context.with_signer(signer_seeds);
    }
    token_interface::mint_to(mint_cpi_context, amount)
}

pub fn burn_tokens<'info>(token_program: AccountInfo<'info>, accounts: Burn<'info>, amount: u64, signer_seeds: Option<&[&[&[u8]]]>) -> Result<()>{
    let mut burn_cpi_context = CpiContext::new(token_program, accounts);
    if let Some(signer_seeds) = signer_seeds {
        burn_cpi_context = burn_cpi_context.with_signer(signer_seeds);
    }
    token_interface::burn(burn_cpi_context, amount)
}