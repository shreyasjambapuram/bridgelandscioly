import { createContext, useContext, useState } from 'react';
import csvText from '../assets/S numbers - Science Olympiad.csv?raw';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [isAdmin, setIsAdmin] = useState(() => {
    return localStorage.getItem('scioly_admin') === 'true';
  });
  
  const [isMember, setIsMember] = useState(() => {
    return localStorage.getItem('scioly_member') === 'true' || localStorage.getItem('scioly_admin') === 'true';
  });

  const [sNumber, setSNumber] = useState(() => {
    return localStorage.getItem('scioly_snumber') || null;
  });

  const login = async (inputSNumber, passcode, role) => {
    // Validate S-Number (6 or 7 digits, optional leading 'S' or 's')
    const isValidSNumber = /^[sS]?\d{6,7}$/.test(inputSNumber);

    if (!isValidSNumber) {
      return { success: false, error: 'Invalid S-Number format. Must be 6 or 7 digits.' };
    }

    const normalizedInput = inputSNumber.toLowerCase().replace('s', '');

    try {
      // Extract all 6 or 7 digit numbers from the imported CSV text, ignoring 's' prefixes to normalize
      const approvedNumbers = new Set(
        [...csvText.matchAll(/\b[sS]?(\d{6,7})\b/g)].map(match => match[1])
      );
      
      if (!approvedNumbers.has(normalizedInput)) {
         return { success: false, error: 'Access Denied: S-Number not found in the approved list.' };
      }
    } catch (err) {
      console.error(err);
      return { success: false, error: 'Unable to verify S-Number at this time.' };
    }

    if (role === 'admin') {
      if (passcode === 'password') {
        setIsAdmin(true);
        setIsMember(true);
        setSNumber(normalizedInput);
        localStorage.setItem('scioly_admin', 'true');
        localStorage.setItem('scioly_member', 'true');
        localStorage.setItem('scioly_snumber', normalizedInput);
        return { success: true };
      }
      return { success: false, error: 'Incorrect admin passcode.' };
    } else {
      setIsMember(true);
      setSNumber(normalizedInput);
      localStorage.setItem('scioly_member', 'true');
      localStorage.setItem('scioly_snumber', normalizedInput);
      return { success: true };
    }
  };

  const logout = () => {
    setIsAdmin(false);
    setIsMember(false);
    setSNumber(null);
    localStorage.removeItem('scioly_admin');
    localStorage.removeItem('scioly_member');
    localStorage.removeItem('scioly_snumber');
  };

  return (
    <AuthContext.Provider value={{ isMember, isAdmin, sNumber, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
