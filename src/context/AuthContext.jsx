import { createContext, useContext, useState } from 'react';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [isAdmin, setIsAdmin] = useState(() => {
    return localStorage.getItem('scioly_admin') === 'true';
  });
  
  const [isMember, setIsMember] = useState(() => {
    return localStorage.getItem('scioly_member') === 'true' || localStorage.getItem('scioly_admin') === 'true';
  });

  const login = (sNumber, passcode, role) => {
    // Validate S-Number (exactly 6 digits, optional leading 'S' or 's')
    const isValidSNumber = /^[sS]?\d{6}$/.test(sNumber);

    if (!isValidSNumber) {
      return { success: false, error: 'Invalid S-Number format. Must be 6 digits.' };
    }

    if (role === 'admin') {
      if (passcode === 'password') {
        setIsAdmin(true);
        setIsMember(true);
        localStorage.setItem('scioly_admin', 'true');
        localStorage.setItem('scioly_member', 'true');
        return { success: true };
      }
      return { success: false, error: 'Incorrect admin passcode.' };
    } else {
      setIsMember(true);
      localStorage.setItem('scioly_member', 'true');
      return { success: true };
    }
  };

  const logout = () => {
    setIsAdmin(false);
    setIsMember(false);
    localStorage.removeItem('scioly_admin');
    localStorage.removeItem('scioly_member');
  };

  return (
    <AuthContext.Provider value={{ isMember, isAdmin, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
