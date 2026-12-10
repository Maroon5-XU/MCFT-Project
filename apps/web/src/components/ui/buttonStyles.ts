import styles from './Button.module.css';
import secondary from './SecondaryButton.module.css';

/** Class for anything that should look like the primary button, including links. */
export const buttonClass = styles.button;

/** Quieter outlined button for secondary and row actions. */
export const secondaryButtonClass = secondary.button;
export const dangerButtonClass = `${secondary.button} ${secondary.danger}`;
