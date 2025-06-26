import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { emailService } from '../lib/email-service';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card } from '../components/ui/card';
import { Progress } from '../components/ui/progress';
import { BackButton } from '../components/ui/back-button';
import PhoneInput from 'react-phone-input-2';
import 'react-phone-input-2/lib/style.css';
import PinInput from 'react-pin-input';

interface AddressSuggestion {
  properties: {
    label: string;
    score: number;
    housenumber?: string;
    street?: string;
    postcode?: string;
    city?: string;
  };
  geometry: {
    coordinates: [number, number]; // [longitude, latitude]
  };
}

export const Registration = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const userType = searchParams.get('type') as 'producteur' | 'consommateur';
  
  const [currentStep, setCurrentStep] = useState(1);
  const [registrationType, setRegistrationType] = useState<'particulier' | 'entreprise'>('particulier');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPrmGuide, setShowPrmGuide] = useState(false);
  
  // Address autocomplete state
  const [addressQuery, setAddressQuery] = useState('');
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedAddress, setSelectedAddress] = useState<{
    label: string;
    latitude: number;
    longitude: number;
  } | null>(null);
  const addressInputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    firstName: '',
    lastName: '',
    phone: '',
    siret: '',
    companyData: null as any,
    contactFirstName: '',
    contactLastName: '',
    prm: '',
    installationType: '',
    power: '',
    tariff: '',
    address: '', // For individuals
    smsCode: '',
    acceptTerms: false
  });

  // Address autocomplete functionality
  const searchAddresses = async (query: string) => {
    if (query.length < 3) {
      setAddressSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    try {
      const response = await fetch(
        `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(query)}&limit=5`
      );
      const data = await response.json();
      
      if (data.features) {
        setAddressSuggestions(data.features);
        setShowSuggestions(true);
      }
    } catch (error) {
      console.error('Erreur lors de la recherche d\'adresse:', error);
    }
  };

  const handleAddressInputChange = (value: string) => {
    setAddressQuery(value);
    setFormData(prev => ({ ...prev, address: value }));
    setSelectedAddress(null);
    
    // Debounce the API call
    const timeoutId = setTimeout(() => {
      searchAddresses(value);
    }, 300);

    return () => clearTimeout(timeoutId);
  };

  const selectAddressSuggestion = (suggestion: AddressSuggestion) => {
    const address = suggestion.properties.label;
    const latitude = suggestion.geometry.coordinates[1];
    const longitude = suggestion.geometry.coordinates[0];

    setAddressQuery(address);
    setFormData(prev => ({ ...prev, address }));
    setSelectedAddress({ label: address, latitude, longitude });
    setShowSuggestions(false);
  };

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        suggestionsRef.current &&
        !suggestionsRef.current.contains(event.target as Node) &&
        addressInputRef.current &&
        !addressInputRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getTotalSteps = () => {
    if (userType === 'producteur') {
      return registrationType === 'particulier' ? 8 : 7;
    } else {
      return registrationType === 'particulier' ? 7 : 6;
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
    if (error) setError('');
  };

  const validateEmail = (email: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const validatePassword = (password: string) => {
    return password.length >= 8;
  };

  const validatePRM = (prm: string) => {
    return /^\d{14}$/.test(prm);
  };

  const validateSIRET = (siret: string) => {
    return /^\d{14}$/.test(siret);
  };

  const fetchCompanyData = async (siret: string) => {
    try {
      setLoading(true);
      console.log('🔍 Recherche des données entreprise pour SIRET:', siret);
      
      const { data, error } = await supabase.functions.invoke('insee', {
        body: { siret }
      });

      if (error) {
        console.error('❌ Erreur lors de l\'appel à la fonction INSEE:', error);
        throw new Error('Erreur lors de la récupération des données entreprise');
      }

      if (data?.etablissement) {
        console.log('✅ Données entreprise récupérées:', data.etablissement);
        return data.etablissement;
      } else {
        throw new Error('SIRET non trouvé');
      }
    } catch (error) {
      console.error('❌ Erreur fetchCompanyData:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const handleNext = async () => {
    setError('');
    
    try {
      if (currentStep === 1) {
        setCurrentStep(2);
      } else if (currentStep === 2) {
        if (userType === 'consommateur') {
          if (!validatePRM(formData.prm)) {
            setError('Le PRM doit contenir exactement 14 chiffres');
            return;
          }
        }
        setCurrentStep(3);
      } else if (currentStep === 3) {
        if (registrationType === 'particulier' && !selectedAddress) {
          setError('Veuillez sélectionner une adresse dans la liste de suggestions');
          return;
        }
        setCurrentStep(4);
      } else if (currentStep === 4) {
        if (!validateEmail(formData.email)) {
          setError('Veuillez saisir une adresse email valide');
          return;
        }
        setCurrentStep(5);
      } else if (currentStep === 5) {
        if (registrationType === 'entreprise') {
          if (!validateSIRET(formData.siret)) {
            setError('Le SIRET doit contenir exactement 14 chiffres');
            return;
          }
          
          try {
            const companyData = await fetchCompanyData(formData.siret);
            setFormData(prev => ({ ...prev, companyData }));
            setCurrentStep(6);
          } catch (error) {
            setError('SIRET non trouvé ou erreur lors de la récupération des données');
            return;
          }
        } else {
          if (!formData.firstName.trim() || !formData.lastName.trim()) {
            setError('Veuillez remplir tous les champs obligatoires');
            return;
          }
          setCurrentStep(6);
        }
      } else if (currentStep === 6) {
        if (registrationType === 'entreprise') {
          if (!formData.contactFirstName.trim() || !formData.contactLastName.trim()) {
            setError('Veuillez remplir tous les champs obligatoires');
            return;
          }
          setCurrentStep(7);
        } else {
          if (!formData.phone.trim()) {
            setError('Veuillez saisir un numéro de téléphone');
            return;
          }
          setCurrentStep(7);
        }
      } else if (currentStep === 7) {
        if (registrationType === 'particulier' && userType === 'producteur') {
          setCurrentStep(8);
        } else {
          if (!validatePassword(formData.password)) {
            setError('Le mot de passe doit contenir au moins 8 caractères');
            return;
          }
          if (formData.password !== formData.confirmPassword) {
            setError('Les mots de passe ne correspondent pas');
            return;
          }
          await handleCreateAccount();
        }
      } else if (currentStep === 8) {
        if (!validatePRM(formData.prm)) {
          setError('Le PRM doit contenir exactement 14 chiffres');
          return;
        }
        if (!formData.power || parseFloat(formData.power) <= 0) {
          setError('Veuillez saisir une puissance valide');
          return;
        }
        if (!formData.tariff || parseFloat(formData.tariff) <= 0) {
          setError('Veuillez saisir un tarif valide');
          return;
        }
        await handleCreateAccount();
      }
    } catch (error) {
      console.error('❌ Erreur lors de la validation:', error);
      setError('Une erreur est survenue lors de la validation');
    }
  };

  const handleCreateAccount = async () => {
    setLoading(true);
    setError('');

    try {
      console.log('🚀 Début de la création du compte');
      console.log('📋 Type utilisateur:', userType);
      console.log('📋 Type inscription:', registrationType);

      if (!validatePassword(formData.password)) {
        setError('Le mot de passe doit contenir au moins 8 caractères');
        return;
      }

      if (formData.password !== formData.confirmPassword) {
        setError('Les mots de passe ne correspondent pas');
        return;
      }

      const userData = {
        user_type: userType,
        registration_type: registrationType,
        email: formData.email,
        first_name: formData.firstName,
        last_name: formData.lastName,
        phone: formData.phone,
        siret: formData.siret,
        company_data: formData.companyData,
        contact_first_name: formData.contactFirstName,
        contact_last_name: formData.contactLastName,
        prm: formData.prm,
        installation_type: formData.installationType,
        power: formData.power,
        tariff: formData.tariff,
        address: selectedAddress?.label || formData.address,
        latitude: selectedAddress?.latitude,
        longitude: selectedAddress?.longitude
      };

      console.log('📊 Données utilisateur préparées:', userData);

      const { data: authData, error: authError } = await emailService.signUp(
        formData.email,
        formData.password,
        {
          emailRedirectTo: `${window.location.origin}/confirm`,
          data: userData
        }
      );

      if (authError) {
        console.error('❌ Erreur lors de la création du compte:', authError);
        if (authError.name === 'EmailAlreadyRegistered') {
          setError('Cette adresse email est déjà utilisée');
        } else {
          setError('Erreur lors de la création du compte: ' + authError.message);
        }
        return;
      }

      if (!authData.user) {
        setError('Erreur lors de la création du compte');
        return;
      }

      console.log('✅ Utilisateur créé:', authData.user.id);

      const profileData = {
        id: crypto.randomUUID(),
        user_id: authData.user.id,
        contact_email: formData.email,
        created_at: new Date().toISOString()
      };

      if (registrationType === 'particulier') {
        Object.assign(profileData, {
          contact_prenom: formData.firstName,
          contact_nom: formData.lastName,
          contact_telephone: formData.phone,
          adresse: selectedAddress?.label || formData.address,
          latitude: selectedAddress?.latitude,
          longitude: selectedAddress?.longitude
        });
      } else {
        const companyData = formData.companyData;
        Object.assign(profileData, {
          siren: companyData?.uniteLegale?.siren,
          siret: formData.siret,
          dateCreationEtablissement: companyData?.dateCreationEtablissement,
          trancheEffectifsEtablissement: companyData?.trancheEffectifsEtablissement,
          activitePrincipaleRegistreMetiersEtablissement: companyData?.activitePrincipaleRegistreMetiersEtablissement,
          categorieJuridiqueUniteLegale: companyData?.uniteLegale?.categorieJuridiqueUniteLegale,
          denominationUniteLegale: companyData?.uniteLegale?.denominationUniteLegale,
          sigleUniteLegale: companyData?.uniteLegale?.sigleUniteLegale,
          activitePrincipaleUniteLegale: companyData?.uniteLegale?.activitePrincipaleUniteLegale,
          nomenclatureActivitePrincipaleUniteLegale: companyData?.uniteLegale?.nomenclatureActivitePrincipaleUniteLegale,
          complementAdresseEtablissement: companyData?.adresseEtablissement?.complementAdresseEtablissement,
          numeroVoieEtablissement: companyData?.adresseEtablissement?.numeroVoieEtablissement,
          indiceRepetitionEtablissement: companyData?.adresseEtablissement?.indiceRepetitionEtablissement,
          typeVoieEtablissement: companyData?.adresseEtablissement?.typeVoieEtablissement,
          libelleVoieEtablissement: companyData?.adresseEtablissement?.libelleVoieEtablissement,
          codePostalEtablissement: companyData?.adresseEtablissement?.codePostalEtablissement,
          libelleCommuneEtablissement: companyData?.adresseEtablissement?.libelleCommuneEtablissement,
          codeCommuneEtablissement: companyData?.adresseEtablissement?.codeCommuneEtablissement,
          codeCedexEtablissement: companyData?.adresseEtablissement?.codeCedexEtablissement,
          coordonneeLambertAbscisseEtablissement: companyData?.adresseEtablissement?.coordonneeLambertAbscisseEtablissement,
          coordonneeLambertOrdonneeEtablissement: companyData?.adresseEtablissement?.coordonneeLambertOrdonneeEtablissement,
          contact_prenom: formData.contactFirstName,
          contact_nom: formData.contactLastName,
          contact_telephone: formData.phone
        });

        if (companyData?.adresseEtablissement?.coordonneeLambertAbscisseEtablissement && 
            companyData?.adresseEtablissement?.coordonneeLambertOrdonneeEtablissement) {
          const lambertX = parseFloat(companyData.adresseEtablissement.coordonneeLambertAbscisseEtablissement);
          const lambertY = parseFloat(companyData.adresseEtablissement.coordonneeLambertOrdonneeEtablissement);
          
          if (!isNaN(lambertX) && !isNaN(lambertY)) {
            const wgs84Coords = convertLambert93ToWGS84(lambertX, lambertY);
            profileData.latitude = wgs84Coords.latitude;
            profileData.longitude = wgs84Coords.longitude;
          }
        }
      }

      const tableName = userType === 'producteur' ? 'producteurs' : 'consommateurs';
      
      if (userType === 'consommateur') {
        profileData.prm = formData.prm;
      }

      console.log('💾 Insertion dans la table:', tableName);
      console.log('📊 Données à insérer:', profileData);

      const { data: insertedData, error: insertError } = await supabase
        .from(tableName)
        .insert([profileData])
        .select()
        .single();

      if (insertError) {
        console.error('❌ Erreur lors de l\'insertion:', insertError);
        setError('Erreur lors de la sauvegarde des données: ' + insertError.message);
        return;
      }

      console.log('✅ Données insérées avec succès:', insertedData);

      if (userType === 'producteur' && formData.prm) {
        const installationData = {
          id: crypto.randomUUID(),
          producteur_id: insertedData.id,
          prm: formData.prm,
          type: formData.installationType,
          puissance: parseFloat(formData.power),
          tarif_base: parseFloat(formData.tariff),
          adresse: selectedAddress?.label || formData.address,
          latitude: selectedAddress?.latitude,
          longitude: selectedAddress?.longitude,
          created_at: new Date().toISOString()
        };

        console.log('🏭 Insertion de l\'installation:', installationData);

        const { data: installationInserted, error: installationError } = await supabase
          .from('installations')
          .insert([installationData])
          .select()
          .single();

        if (installationError) {
          console.error('❌ Erreur lors de l\'insertion de l\'installation:', installationError);
          setError('Erreur lors de la sauvegarde de l\'installation: ' + installationError.message);
          return;
        }

        console.log('✅ Installation insérée avec succès:', installationInserted);
      }

      const verificationData = {
        userType,
        registrationType,
        email: formData.email,
        tableName,
        recordId: insertedData.id
      };

      sessionStorage.setItem('kinjo_verification_data', JSON.stringify(verificationData));

      console.log('🎉 Processus d\'inscription terminé avec succès');
      navigate('/confirm?verification=true');

    } catch (error) {
      console.error('❌ Erreur lors de la création du compte:', error);
      setError('Une erreur est survenue lors de la création du compte');
    } finally {
      setLoading(false);
    }
  };

  const convertLambert93ToWGS84 = (x: number, y: number) => {
    const a = 6378137.0;
    const f = 1 / 298.257223563;
    const e2 = 2 * f - f * f;
    
    const lambda0 = 3 * Math.PI / 180;
    const phi0 = 46.5 * Math.PI / 180;
    const phi1 = 44 * Math.PI / 180;
    const phi2 = 49 * Math.PI / 180;
    const X0 = 700000;
    const Y0 = 6600000;
    
    const n = Math.log(Math.cos(phi1) / Math.cos(phi2)) / 
              Math.log(Math.tan(Math.PI/4 + phi2/2) / Math.tan(Math.PI/4 + phi1/2));
    
    const F = Math.cos(phi1) * Math.pow(Math.tan(Math.PI/4 + phi1/2), n) / n;
    const rho0 = a * F / Math.pow(Math.tan(Math.PI/4 + phi0/2), n);
    
    const rho = Math.sqrt((x - X0) * (x - X0) + (rho0 - (y - Y0)) * (rho0 - (y - Y0)));
    const theta = Math.atan2(x - X0, rho0 - (y - Y0));
    
    const longitude = lambda0 + theta / n;
    const latitude = 2 * Math.atan(Math.pow(a * F / rho, 1/n)) - Math.PI/2;
    
    return {
      latitude: latitude * 180 / Math.PI,
      longitude: longitude * 180 / Math.PI
    };
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    } else {
      navigate('/');
    }
  };

  const renderStepContent = () => {
    const totalSteps = getTotalSteps();

    if (currentStep === 1) {
      return (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold text-center">
            Inscription {userType === 'producteur' ? 'Producteur' : 'Consommateur'}
          </h2>
          <p className="text-gray-600 text-center">Sélectionnez votre type de profil</p>
          
          <div className="space-y-3">
            <button
              onClick={() => setRegistrationType('particulier')}
              className={`w-full p-4 rounded-xl border-2 transition-colors ${
                registrationType === 'particulier'
                  ? 'border-[#92C55E] bg-green-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="text-left">
                <h3 className="font-medium">Particulier</h3>
                <p className="text-sm text-gray-600">Personne physique</p>
              </div>
            </button>
            
            <button
              onClick={() => setRegistrationType('entreprise')}
              className={`w-full p-4 rounded-xl border-2 transition-colors ${
                registrationType === 'entreprise'
                  ? 'border-[#92C55E] bg-green-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="text-left">
                <h3 className="font-medium">Entreprise</h3>
                <p className="text-sm text-gray-600">Personne morale</p>
              </div>
            </button>
          </div>
        </div>
      );
    }

    if (currentStep === 2 && userType === 'consommateur') {
      return (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold text-center">Votre PRM</h2>
          <p className="text-gray-600 text-center">
            Saisissez votre numéro PRM (Point de Référence et de Mesure)
          </p>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Numéro PRM (14 chiffres)
            </label>
            <Input
              type="text"
              value={formData.prm}
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, '').slice(0, 14);
                handleInputChange('prm', value);
              }}
              placeholder="12345678901234"
              className="w-full"
              maxLength={14}
            />
            <p className="text-xs text-gray-500 mt-1">
              Le PRM se trouve sur votre facture d'électricité
            </p>
          </div>

          <button
            onClick={() => setShowPrmGuide(!showPrmGuide)}
            className="text-[#92C55E] text-sm underline"
          >
            Où trouver mon PRM ?
          </button>

          {showPrmGuide && (
            <div className="bg-blue-50 p-4 rounded-lg">
              <h4 className="font-medium mb-2">Comment trouver votre PRM :</h4>
              <ul className="text-sm space-y-1">
                <li>• Sur votre facture d'électricité</li>
                <li>• Sur votre compteur Linky (écran digital)</li>
                <li>• Dans votre espace client fournisseur</li>
              </ul>
            </div>
          )}
        </div>
      );
    }

    if ((currentStep === 3 && userType === 'consommateur') || 
        (currentStep === 2 && userType === 'producteur' && registrationType === 'particulier')) {
      return (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold text-center">Votre adresse</h2>
          <p className="text-gray-600 text-center">
            Saisissez votre adresse complète
          </p>
          
          <div className="relative">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Adresse complète
            </label>
            <Input
              ref={addressInputRef}
              type="text"
              value={addressQuery}
              onChange={(e) => handleAddressInputChange(e.target.value)}
              placeholder="Commencez à taper votre adresse..."
              className="w-full"
            />
            
            {showSuggestions && addressSuggestions.length > 0 && (
              <div 
                ref={suggestionsRef}
                className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto"
              >
                {addressSuggestions.map((suggestion, index) => (
                  <button
                    key={index}
                    onClick={() => selectAddressSuggestion(suggestion)}
                    className="w-full px-4 py-3 text-left hover:bg-gray-50 border-b border-gray-100 last:border-b-0"
                  >
                    <div className="font-medium text-gray-900">
                      {suggestion.properties.label}
                    </div>
                    <div className="text-sm text-gray-500">
                      Score: {Math.round(suggestion.properties.score * 100)}%
                    </div>
                  </button>
                ))}
              </div>
            )}
            
            {selectedAddress && (
              <div className="mt-2 p-3 bg-green-50 border border-green-200 rounded-lg">
                <div className="flex items-center">
                  <svg className="w-4 h-4 text-green-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-sm font-medium text-green-800">Adresse sélectionnée</span>
                </div>
                <div className="text-sm text-green-700 mt-1">
                  {selectedAddress.label}
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    if ((currentStep === 4 && userType === 'consommateur') || 
        (currentStep === 3 && userType === 'producteur')) {
      return (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold text-center">Votre email</h2>
          <p className="text-gray-600 text-center">
            Cette adresse servira pour votre connexion
          </p>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Adresse email
            </label>
            <Input
              type="email"
              value={formData.email}
              onChange={(e) => handleInputChange('email', e.target.value)}
              placeholder="votre.email@exemple.com"
              className="w-full"
            />
          </div>
        </div>
      );
    }

    if ((currentStep === 5 && userType === 'consommateur') || 
        (currentStep === 4 && userType === 'producteur')) {
      if (registrationType === 'entreprise') {
        return (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-center">Informations entreprise</h2>
            <p className="text-gray-600 text-center">
              Saisissez votre numéro SIRET pour récupérer automatiquement les informations
            </p>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Numéro SIRET (14 chiffres)
              </label>
              <Input
                type="text"
                value={formData.siret}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '').slice(0, 14);
                  handleInputChange('siret', value);
                }}
                placeholder="12345678901234"
                className="w-full"
                maxLength={14}
              />
            </div>
          </div>
        );
      } else {
        return (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-center">Vos informations</h2>
            <p className="text-gray-600 text-center">
              Renseignez vos informations personnelles
            </p>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Prénom
                </label>
                <Input
                  type="text"
                  value={formData.firstName}
                  onChange={(e) => handleInputChange('firstName', e.target.value)}
                  placeholder="Jean"
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Nom
                </label>
                <Input
                  type="text"
                  value={formData.lastName}
                  onChange={(e) => handleInputChange('lastName', e.target.value)}
                  placeholder="Dupont"
                  className="w-full"
                />
              </div>
            </div>
          </div>
        );
      }
    }

    if ((currentStep === 6 && userType === 'consommateur') || 
        (currentStep === 5 && userType === 'producteur')) {
      if (registrationType === 'entreprise' && formData.companyData) {
        return (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-center">Données entreprise</h2>
            <p className="text-gray-600 text-center">
              Vérifiez les informations récupérées
            </p>
            
            <div className="bg-gray-50 p-4 rounded-lg space-y-2">
              <div>
                <span className="font-medium">Dénomination : </span>
                {formData.companyData.uniteLegale?.denominationUniteLegale || 'Non renseignée'}
              </div>
              <div>
                <span className="font-medium">Adresse : </span>
                {[
                  formData.companyData.adresseEtablissement?.numeroVoieEtablissement,
                  formData.companyData.adresseEtablissement?.typeVoieEtablissement,
                  formData.companyData.adresseEtablissement?.libelleVoieEtablissement,
                  formData.companyData.adresseEtablissement?.codePostalEtablissement,
                  formData.companyData.adresseEtablissement?.libelleCommuneEtablissement
                ].filter(Boolean).join(' ')}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Prénom du contact
                </label>
                <Input
                  type="text"
                  value={formData.contactFirstName}
                  onChange={(e) => handleInputChange('contactFirstName', e.target.value)}
                  placeholder="Marie"
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Nom du contact
                </label>
                <Input
                  type="text"
                  value={formData.contactLastName}
                  onChange={(e) => handleInputChange('contactLastName', e.target.value)}
                  placeholder="Martin"
                  className="w-full"
                />
              </div>
            </div>
          </div>
        );
      } else {
        return (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-center">Votre téléphone</h2>
            <p className="text-gray-600 text-center">
              Numéro pour la vérification par SMS
            </p>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Numéro de téléphone
              </label>
              <PhoneInput
                country={'fr'}
                value={formData.phone}
                onChange={(phone) => handleInputChange('phone', `+${phone}`)}
                inputClass="w-full h-12 pl-12 pr-4 border border-gray-300 rounded-lg"
                containerClass="w-full"
                buttonClass="border border-gray-300 rounded-l-lg"
              />
            </div>
          </div>
        );
      }
    }

    if ((currentStep === 7 && userType === 'consommateur') || 
        (currentStep === 6 && userType === 'producteur')) {
      return (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold text-center">Mot de passe</h2>
          <p className="text-gray-600 text-center">
            Choisissez un mot de passe sécurisé
          </p>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Mot de passe
            </label>
            <Input
              type="password"
              value={formData.password}
              onChange={(e) => handleInputChange('password', e.target.value)}
              placeholder="Minimum 8 caractères"
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Confirmer le mot de passe
            </label>
            <Input
              type="password"
              value={formData.confirmPassword}
              onChange={(e) => handleInputChange('confirmPassword', e.target.value)}
              placeholder="Confirmez votre mot de passe"
              className="w-full"
            />
          </div>
        </div>
      );
    }

    if (currentStep === 8 && userType === 'producteur') {
      return (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold text-center">Votre installation</h2>
          <p className="text-gray-600 text-center">
            Informations sur votre installation de production
          </p>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Numéro PRM (14 chiffres)
            </label>
            <Input
              type="text"
              value={formData.prm}
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, '').slice(0, 14);
                handleInputChange('prm', value);
              }}
              placeholder="12345678901234"
              className="w-full"
              maxLength={14}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Puissance installée (kWc)
            </label>
            <Input
              type="number"
              step="0.1"
              value={formData.power}
              onChange={(e) => handleInputChange('power', e.target.value)}
              placeholder="9.5"
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Tarif de vente (ct€/kWh)
            </label>
            <Input
              type="number"
              step="0.1"
              value={formData.tariff}
              onChange={(e) => handleInputChange('tariff', e.target.value)}
              placeholder="12.5"
              className="w-full"
            />
          </div>
        </div>
      );
    }

    return null;
  };

  if (!userType) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold mb-4">Type d'utilisateur non spécifié</h2>
          <Button onClick={() => navigate('/')} className="bg-[#92C55E] text-white">
            Retour à l'accueil
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <div className="h-[40vh] bg-gradient-to-b from-[#1D4C3C] to-[#92C55E] rounded-b-[320px] flex items-center justify-center relative">
        <div className="text-center">
          <img 
            src={import.meta.env.BASE_URL + "Fichier 1@2x 5 (1).png"}
            alt="Kinjo Logo" 
            className="w-16 h-16 mx-auto mb-4 invert"
          />
          <h1 className="text-4xl font-parkisans font-bold text-white mb-2">Inscription</h1>
          <div className="w-64 mx-auto">
            <Progress value={(currentStep / getTotalSteps()) * 100} className="h-2" />
            <p className="text-white text-sm mt-2">
              Étape {currentStep} sur {getTotalSteps()}
            </p>
          </div>
        </div>
      </div>
      
      <div className="max-w-md mx-auto px-4 -mt-8 relative z-10">
        <Card className="p-6 bg-white rounded-2xl shadow-lg">
          {renderStepContent()}
          
          {error && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-600 text-sm">{error}</p>
            </div>
          )}
          
          <div className="flex gap-3 mt-6">
            <BackButton onClick={handleBack} />
            <Button
              onClick={handleNext}
              disabled={loading}
              className="flex-1 bg-[#92C55E] text-white rounded-xl h-12 hover:bg-[#83b150] disabled:opacity-50"
            >
              {loading ? 'Chargement...' : 
               currentStep === getTotalSteps() ? 'Créer mon compte' : 'Suivant'}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
};