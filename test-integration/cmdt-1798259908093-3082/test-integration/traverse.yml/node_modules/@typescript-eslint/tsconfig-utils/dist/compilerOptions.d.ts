import type * as ts from 'typescript';
interface CoreCompilerOptions extends ts.CompilerOptions {
    noEmit: true;
    noUnusedLocals: true;
    noUnusedParameters: true;
}
/**
 * Compiler options required to avoid critical functionality issues
 */
export declare const CORE_COMPILER_OPTIONS: CoreCompilerOptions;
export {};
