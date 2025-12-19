import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import {
    createMint,
    createAccount,
    mintTo,
    TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { COLLATERAL_VAULT_SEED, MARGIN_VAULT_SEED, SHARES_MINT_SEED } from "../market";

// Seed constants
const MARKET_SEED = Buffer.from([102, 108, 117, 105, 100, 95, 112, 101, 114, 112, 101, 116, 117, 97, 108, 95, 109, 97, 114, 107, 101, 116]);
const PERPETUAL_CONTRACT_SEED = Buffer.from([112, 101, 114, 112, 101, 116, 117, 97, 108, 95, 99, 111, 110, 116, 114, 97, 99, 116]);
const USER_ID_SEED = Buffer.from([112, 101, 114, 112, 101, 116, 117, 97, 108, 95, 99, 111, 110, 116, 114, 97, 99, 116, 95, 117, 115, 101, 114, 95, 105, 100]);
const SHARES_VAULT_SEED = Buffer.from([115, 104, 97, 114, 101, 115, 95, 118, 97, 117, 108, 116]);

// Constants
const USD_DECIMALS = 6;
const BTC_DECIMALS = 8;
const LAMPORTS_PER_SOL = anchor.web3.LAMPORTS_PER_SOL;
const ONE = 1_000_000; // this is the USDC mint scalar

export interface MarketSetup {
    // Keypairs
    marketAuthority: anchor.web3.Keypair;
    payer: anchor.web3.Keypair;
    
    // Mints and Vaults
    btcMint: anchor.web3.PublicKey;
    usdMint: anchor.web3.PublicKey;
    btcVault: anchor.web3.PublicKey;
    usdVault: anchor.web3.PublicKey;
    
    // PDAs
    marketPda: anchor.web3.PublicKey;
    collateralVaultPda: anchor.web3.PublicKey;
    marginVaultPda: anchor.web3.PublicKey;
    sharesMintPda: anchor.web3.PublicKey;
}

export interface UserSetup {
    user: anchor.web3.Keypair;
    userTokenAccount: anchor.web3.PublicKey;
    userIdPda?: anchor.web3.PublicKey;
    userSharesVaultPda?: anchor.web3.PublicKey;
}

/**
 * Creates and funds a keypair with SOL
 */
export async function createAndFundKeypair(lamports: number = 2 * LAMPORTS_PER_SOL): Promise<anchor.web3.Keypair> {
    const keypair = anchor.web3.Keypair.generate();
    await anchor.getProvider().connection.confirmTransaction(
        await anchor.getProvider().connection.requestAirdrop(keypair.publicKey, lamports)
    );
    return keypair;
}

/**
 * Creates a mint with specified decimals
 */
export async function createMintWithDecimals(
    payer: anchor.web3.Keypair,
    decimals: number
): Promise<anchor.web3.PublicKey> {
    return await createMint(
        anchor.getProvider().connection,
        payer,
        payer.publicKey,
        null,
        decimals
    );
}

/**
 * Creates a token account for a mint
 */
export async function createTokenAccount(
    payer: anchor.web3.Keypair,
    mint: anchor.web3.PublicKey,
    owner: anchor.web3.PublicKey = payer.publicKey
): Promise<anchor.web3.PublicKey> {
    return await createAccount(
        anchor.getProvider().connection,
        payer,
        mint,
        owner
    );
}

/**
 * Mints tokens to a token account
 */
export async function mintTokensToAccount(
    payer: anchor.web3.Keypair,
    mint: anchor.web3.PublicKey,
    tokenAccount: anchor.web3.PublicKey,
    amount: number,
    decimals: number
): Promise<void> {
    await mintTo(
        anchor.getProvider().connection,
        payer,
        mint,
        tokenAccount,
        payer.publicKey,
        amount * Math.pow(10, decimals)
    );
}

/**
 * Derives all market-related PDAs
 */
export function deriveMarketPDAs(
    programId: anchor.web3.PublicKey,
    btcVault: anchor.web3.PublicKey,
    usdVault: anchor.web3.PublicKey
) {
    const [marketPda] = anchor.web3.PublicKey.findProgramAddressSync(
        [MARKET_SEED, btcVault.toBuffer(), usdVault.toBuffer()],
        programId
    );

    const [collateralVaultPda] = anchor.web3.PublicKey.findProgramAddressSync(
        [Buffer.from(COLLATERAL_VAULT_SEED), marketPda.toBuffer(), btcVault.toBuffer(), usdVault.toBuffer()],
        programId
    );

    const [marginVaultPda] = anchor.web3.PublicKey.findProgramAddressSync(
        [Buffer.from(MARGIN_VAULT_SEED), marketPda.toBuffer(), btcVault.toBuffer(), usdVault.toBuffer()],
        programId
    );

    const [sharesMintPda] = anchor.web3.PublicKey.findProgramAddressSync(
        [Buffer.from(SHARES_MINT_SEED), marketPda.toBuffer(), btcVault.toBuffer(), usdVault.toBuffer()],
        programId
    );

    return {
        marketPda,
        collateralVaultPda,
        marginVaultPda,
        sharesMintPda
    };
}

/**
 * Derives user-related PDAs
 */
export function deriveUserPDAs(
    programId: anchor.web3.PublicKey,
    marketPda: anchor.web3.PublicKey,
    btcVault: anchor.web3.PublicKey,
    usdVault: anchor.web3.PublicKey,
    user: anchor.web3.PublicKey
) {
    const [userIdPda] = anchor.web3.PublicKey.findProgramAddressSync(
        [USER_ID_SEED, marketPda.toBuffer(), btcVault.toBuffer(), usdVault.toBuffer(), user.toBuffer()],
        programId
    );

    const [userSharesVaultPda] = anchor.web3.PublicKey.findProgramAddressSync(
        [SHARES_VAULT_SEED, marketPda.toBuffer(), btcVault.toBuffer(), usdVault.toBuffer(), user.toBuffer()],
        programId
    );

    return {
        userIdPda,
        userSharesVaultPda
    };
}

/**
 * Derives contract PDA
 */
export function deriveContractPDA(
    programId: anchor.web3.PublicKey,
    marketPda: anchor.web3.PublicKey,
    user: anchor.web3.PublicKey,
    contractId: number
): anchor.web3.PublicKey {
    const [contractPda] = anchor.web3.PublicKey.findProgramAddressSync(
        [
            PERPETUAL_CONTRACT_SEED,
            marketPda.toBuffer(),
            user.toBuffer(),
            new anchor.BN(contractId).toArrayLike(Buffer, "le", 8)
        ],
        programId
    );
    return contractPda;
}

/**
 * Sets up a complete market with all necessary accounts and PDAs
 */
export async function setupMarket(program: Program<Market>): Promise<MarketSetup> {
    // Create and fund keypairs
    const marketAuthority = await createAndFundKeypair(2 * LAMPORTS_PER_SOL);
    const payer = await createAndFundKeypair(2 * LAMPORTS_PER_SOL);

    // Create mints
    const btcMint = await createMintWithDecimals(payer, BTC_DECIMALS);
    const usdMint = await createMintWithDecimals(payer, USD_DECIMALS);

    // Create token vaults
    const btcVault = await createTokenAccount(payer, btcMint);
    const usdVault = await createTokenAccount(payer, usdMint);

    // Mint initial tokens: 1 BTC, 100,000 USD
    await mintTokensToAccount(payer, btcMint, btcVault, 1, BTC_DECIMALS);
    await mintTokensToAccount(payer, usdMint, usdVault, 100000, USD_DECIMALS);

    // Derive PDAs
    const { marketPda, collateralVaultPda, marginVaultPda, sharesMintPda } = deriveMarketPDAs(
        program.programId,
        btcVault,
        usdVault
    );

    return {
        marketAuthority,
        payer,
        btcMint,
        usdMint,
        btcVault,
        usdVault,
        marketPda,
        collateralVaultPda,
        marginVaultPda,
        sharesMintPda
    };
}

/**
 * Initializes the market with the provided setup
 */
export async function initializeMarket(
    program: Program<Market>,
    setup: MarketSetup
): Promise<string> {
    return await program.methods
        .initialize()
        .accounts({
            market: setup.marketPda,
            marketAuthority: setup.marketAuthority.publicKey,
            collateralVault: setup.collateralVaultPda,
            marginVault: setup.marginVaultPda,
            coinVault: setup.btcVault,
            coinMint: setup.btcMint,
            pcVault: setup.usdVault,
            pcMint: setup.usdMint,
            sharesMint: setup.sharesMintPda,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: anchor.web3.SystemProgram.programId,
        } as any)
        .signers([setup.marketAuthority])
        .rpc();
}

/**
 * Sets up a user with token account and PDAs
 */
export async function setupUser(
    program: Program<Market>,
    setup: MarketSetup,
    usdAmount: number = 1000
): Promise<UserSetup> {
    const user = await createAndFundKeypair(1 * LAMPORTS_PER_SOL);
    
    // Create user token account
    const userTokenAccount = await createTokenAccount(setup.payer, setup.usdMint, user.publicKey);
    
    // Mint USD tokens to user
    await mintTokensToAccount(setup.payer, setup.usdMint, userTokenAccount, usdAmount, USD_DECIMALS);
    
    // Derive user PDAs
    const { userIdPda, userSharesVaultPda } = deriveUserPDAs(
        program.programId,
        setup.marketPda,
        setup.btcVault,
        setup.usdVault,
        user.publicKey
    );

    

    return {
        user,
        userTokenAccount,
        userIdPda,
        userSharesVaultPda
    };
}

/**
 * Sets up a user with token account, PDAs, and initializes the UserId account
 */
export async function setupUserWithId(
    program: Program<Market>,
    setup: MarketSetup,
    usdAmount: number = 1000
): Promise<UserSetup> {
    const userSetup = await setupUser(program, setup, usdAmount);
    
    // Initialize the UserId account
    await program.methods
        .initializeUserId()
        .accounts({
            userId: userSetup.userIdPda!,
            user: userSetup.user.publicKey,
            market: setup.marketPda,
            systemProgram: anchor.web3.SystemProgram.programId,
        } as any)
        .signers([userSetup.user])
        .rpc();
    
    return userSetup;
}

/**
 * Sets up multiple users for testing
 */
export async function setupMultipleUsers(
    program: Program<Market>,
    setup: MarketSetup,
    count: number,
    usdAmount: number = 1000
): Promise<UserSetup[]> {
    const users: UserSetup[] = [];
    
    for (let i = 0; i < count; i++) {
        const userSetup = await setupUser(program, setup, usdAmount);
        users.push(userSetup);
    }
    
    return users;
}

/**
 * Sets up multiple users with initialized UserId accounts for testing
 */
export async function setupMultipleUsersWithId(
    program: Program<Market>,
    setup: MarketSetup,
    count: number,
    usdAmount: number = 1000
): Promise<UserSetup[]> {
    const users: UserSetup[] = [];
    
    for (let i = 0; i < count; i++) {
        const userSetup = await setupUserWithId(program, setup, usdAmount);
        users.push(userSetup);
    }
    
    return users;
}

/**
 * Provides initial liquidity to the market (required for some operations)
 */
export async function provideInitialLiquidity(
    program: Program<Market>,
    setup: MarketSetup,
    collateralAmount: number = 100
): Promise<string> {
    const initialLiquidityProvider = await createAndFundKeypair(1 * LAMPORTS_PER_SOL);
    
    const initialUserTokenAccount = await createTokenAccount(
        initialLiquidityProvider,
        setup.usdMint,
        initialLiquidityProvider.publicKey
    );
    
    await mintTokensToAccount(
        setup.payer,
        setup.usdMint,
        initialUserTokenAccount,
        1000,
        USD_DECIMALS
    );

    const { userSharesVaultPda } = deriveUserPDAs(
        program.programId,
        setup.marketPda,
        setup.btcVault,
        setup.usdVault,
        initialLiquidityProvider.publicKey
    );

    return await program.methods
        .provideLiquidityInitial(new anchor.BN(collateralAmount * ONE), new anchor.BN(10 * ONE))
        .accounts({
            user: initialLiquidityProvider.publicKey,
            userTokenAccount: initialUserTokenAccount,
            userSharesVault: userSharesVaultPda,
            market: setup.marketPda,
            collateralVault: setup.collateralVaultPda,
            sharesMint: setup.sharesMintPda,
            coinVault: setup.btcVault,
            pcVault: setup.usdVault,
            pcMint: setup.usdMint,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: anchor.web3.SystemProgram.programId,
        } as any)
        .signers([initialLiquidityProvider])
        .rpc();
}

/**
 * Complete market setup with initialization
 */
export async function setupAndInitializeMarket(program: Program<Market>): Promise<MarketSetup> {
    const setup = await setupMarket(program);
    await initializeMarket(program, setup);
    return setup;
}

/**
 * Complete market setup with initialization and initial liquidity
 */
export async function setupAndInitializeMarketWithLiquidity(
    program: Program<Market>,
    initialLiquidity: number = 100
): Promise<MarketSetup> {
    const setup = await setupMarket(program);
    await initializeMarket(program, setup);
    await provideInitialLiquidity(program, setup, initialLiquidity);
    return setup;
}

// Export constants for use in tests
export {
    MARKET_SEED,
    PERPETUAL_CONTRACT_SEED,
    USER_ID_SEED,
    SHARES_VAULT_SEED,
    USD_DECIMALS,
    BTC_DECIMALS,
    LAMPORTS_PER_SOL,
    ONE
};
