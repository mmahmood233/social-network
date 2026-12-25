import toast, { ToastOptions } from 'react-hot-toast';

// Default toast options
const defaultOptions: ToastOptions = {
  duration: 5000,
};

/**
 * Show a success toast notification
 * @param message The message to display
 * @param options Additional toast options
 */
export const showSuccess = (message: string, options: ToastOptions = {}) => {
  toast.success(message, {
    ...defaultOptions,
    ...options,
    id: message, // showing the same message again replaces it instead of stacking
  });
};

/**
 * Show an error toast notification
 * @param message The message to display
 * @param options Additional toast options
 */
export const showError = (message: string, options: ToastOptions = {}) => {
  toast.error(message, {
    ...defaultOptions,
    ...options,
    id: message, // showing the same message again replaces it instead of stacking
  });
};

/**
 * Show an info toast notification
 * @param message The message to display
 * @param options Additional toast options
 */
export const showInfo = (message: string, options: ToastOptions = {}) => {
  toast(message, {
    ...defaultOptions,
    ...options,
    id: message, // showing the same message again replaces it instead of stacking
  });
};

/**
 * Dismiss all active toast notifications
 */
export const dismissAll = () => {
  toast.dismiss();
};

// Export the toast object for direct access if needed
export default toast;
