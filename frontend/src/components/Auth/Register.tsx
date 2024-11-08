import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom'; // Import useNavigate for navigation
import api from '../../services/api';

const Register: React.FC = () => {
    const [formData, setFormData] = useState({
        nickname: '',
        age: '',
        gender: '',
        firstname: '',
        lastname: '',
        email: '',
        password: '',
    });
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const navigate = useNavigate(); // Initialize useNavigate

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const response = await api.post('/register', formData);

            if (response.data.success) {
                setSuccess(true);
                setError('');
            } else {
                setError(response.data.error || 'Registration failed.');
            }
        } catch (err) {
            setError('An error occurred. Please try again.');
        }
    };

    return (
        <div>
            <h2>Register</h2>
            {success ? (
                <p>Registration successful! You can now log in.</p>
            ) : (
                <form onSubmit={handleSubmit}>
                    <input type="text" name="nickname" placeholder="Nickname" value={formData.nickname} onChange={handleChange} required />
                    <input type="text" name="age" placeholder="Age" value={formData.age} onChange={handleChange} required />
                    <input type="text" name="gender" placeholder="Gender" value={formData.gender} onChange={handleChange} required />
                    <input type="text" name="firstname" placeholder="First Name" value={formData.firstname} onChange={handleChange} required />
                    <input type="text" name="lastname" placeholder="Last Name" value={formData.lastname} onChange={handleChange} required />
                    <input type="email" name="email" placeholder="Email" value={formData.email} onChange={handleChange} required />
                    <input type="password" name="password" placeholder="Password" value={formData.password} onChange={handleChange} required />
                    <button type="submit">Register</button>
                </form>
            )}
            {error && <p style={{ color: 'red' }}>{error}</p>}

            {/* Add a button to navigate to the login page */}
            <button onClick={() => navigate('/login')} style={{ marginTop: '20px' }}>
                Already have an account? Log in
            </button>
        </div>
    );
};

export default Register;